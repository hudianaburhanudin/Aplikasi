import Cocoa
import WebKit
import Speech
import AVFoundation

/// Jembatan antara halaman web (WKWebView) dan pengenalan suara native macOS (bahasa Indonesia).
final class SpeechBridge: NSObject, WKScriptMessageHandler {
    weak var web: WKWebView?
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "id-ID"))
    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var wantListening = false
    private var sessionId = 0
    private var lastPartial = ""

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
        switch cmd {
        case "start": start()
        case "stop": stop()
        case "insert":
            if let t = body["text"] as? String { insertIntoFrontApp(t) }
        case "copy":
            if let t = body["text"] as? String {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(t, forType: .string)
            }
        default: break
        }
    }

    /// Menempelkan teks ke aplikasi yang sedang aktif (mis. Word) lewat Cmd+V. Butuh izin Aksesibilitas.
    private func insertIntoFrontApp(_ text: String) {
        let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
        guard AXIsProcessTrustedWithOptions(opts) else { send(["type": "error", "code": "accessibility"]); return }
        let pb = NSPasteboard.general
        let old = pb.string(forType: .string)
        pb.clearContents()
        pb.setString(text, forType: .string)
        let src = CGEventSource(stateID: .combinedSessionState)
        for down in [true, false] {
            let e = CGEvent(keyboardEventSource: src, virtualKey: 9, keyDown: down) // tombol V
            e?.flags = .maskCommand
            e?.post(tap: .cghidEventTap)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            if let o = old { pb.clearContents(); pb.setString(o, forType: .string) }
        }
    }

    private func send(_ dict: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: dict),
              let json = String(data: data, encoding: .utf8) else { return }
        DispatchQueue.main.async {
            self.web?.evaluateJavaScript("window.nativeSpeech && window.nativeSpeech.on(\(json))", completionHandler: nil)
        }
    }
    private func state(_ on: Bool) { send(["type": "state", "on": on]) }
    private func fail(_ code: String) { wantListening = false; send(["type": "error", "code": code]); state(false) }

    private func start() {
        SFSpeechRecognizer.requestAuthorization { status in
            DispatchQueue.main.async {
                guard status == .authorized else { self.fail("not-allowed"); return }
                AVCaptureDevice.requestAccess(for: .audio) { ok in
                    DispatchQueue.main.async {
                        guard ok else { self.fail("not-allowed"); return }
                        self.wantListening = true
                        self.beginSession()
                    }
                }
            }
        }
    }

    private func stop() {
        wantListening = false
        request?.endAudio()          // minta hasil akhir; sesi ditutup di callback
        if engine.isRunning { engine.stop(); engine.inputNode.removeTap(onBus: 0) }
        // pengaman bila callback akhir tidak datang
        let id = sessionId
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) {
            if id == self.sessionId && !self.wantListening { self.finish(id: id) }
        }
        state(false)
    }

    private func beginSession() {
        guard let rec = recognizer, rec.isAvailable else { fail("service-not-allowed"); return }
        task?.cancel(); task = nil
        sessionId += 1
        let id = sessionId
        lastPartial = ""

        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        request = req

        let input = engine.inputNode
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 1024, format: input.outputFormat(forBus: 0)) { buf, _ in
            req.append(buf)
        }
        engine.prepare()
        do { try engine.start() } catch { fail("audio-capture"); return }
        state(true)

        task = rec.recognitionTask(with: req) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self = self, id == self.sessionId else { return }
                if let r = result {
                    let t = r.bestTranscription.formattedString
                    if r.isFinal {
                        if !t.isEmpty { self.send(["type": "final", "text": t]) }
                        self.lastPartial = ""
                        self.finish(id: id)
                    } else {
                        self.lastPartial = t
                        self.send(["type": "partial", "text": t])
                    }
                } else if error != nil {
                    if !self.lastPartial.isEmpty { self.send(["type": "final", "text": self.lastPartial]); self.lastPartial = "" }
                    self.finish(id: id)
                }
            }
        }
    }

    /// Sesi selesai (batas waktu Apple ±1 menit atau berhenti): lanjutkan bila masih diminta.
    private func finish(id: Int) {
        guard id == sessionId else { return }
        if !lastPartial.isEmpty { send(["type": "final", "text": lastPartial]); lastPartial = "" }
        send(["type": "partial", "text": ""])
        if engine.isRunning { engine.stop(); engine.inputNode.removeTap(onBus: 0) }
        request = nil; task = nil
        sessionId += 1
        if wantListening {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { if self.wantListening { self.beginSession() } }
        } else {
            state(false)
        }
    }
}

/// Panel melayang: tetap di atas Word dan tidak merebut fokus saat tombolnya diklik.
final class FloatPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    var window: FloatPanel!
    let bridge = SpeechBridge()

    func applicationDidFinishLaunching(_ n: Notification) {
        buildMenu()
        let cfg = WKWebViewConfiguration()
        cfg.userContentController.add(bridge, name: "native")
        let web = WKWebView(frame: .zero, configuration: cfg)
        bridge.web = web

        window = FloatPanel(contentRect: NSRect(x: 0, y: 0, width: 400, height: 640),
                            styleMask: [.titled, .closable, .resizable, .nonactivatingPanel],
                            backing: .buffered, defer: false)
        window.isFloatingPanel = true
        window.level = .floating
        window.becomesKeyOnlyIfNeeded = true
        window.hidesOnDeactivate = false
        window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        window.title = "Suara Pegon"
        window.contentView = web
        window.minSize = NSSize(width: 320, height: 420)
        window.center()
        window.setFrameAutosaveName("SuaraPegonPanel")
        window.makeKeyAndOrderFront(nil)

        let dir = Bundle.main.resourceURL!.appendingPathComponent("web")
        web.loadFileURL(dir.appendingPathComponent("index.html"), allowingReadAccessTo: dir)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }

    private func buildMenu() {
        let main = NSMenu()
        func item(_ title: String, _ sel: Selector?, _ key: String = "") -> NSMenuItem {
            NSMenuItem(title: title, action: sel, keyEquivalent: key)
        }
        let appItem = NSMenuItem(); main.addItem(appItem)
        let appMenu = NSMenu(); appItem.submenu = appMenu
        appMenu.addItem(item("Tentang Suara Pegon", #selector(NSApplication.orderFrontStandardAboutPanel(_:))))
        appMenu.addItem(.separator())
        appMenu.addItem(item("Sembunyikan Suara Pegon", #selector(NSApplication.hide(_:)), "h"))
        appMenu.addItem(.separator())
        appMenu.addItem(item("Keluar dari Suara Pegon", #selector(NSApplication.terminate(_:)), "q"))

        let editItem = NSMenuItem(); main.addItem(editItem)
        let edit = NSMenu(title: "Edit"); editItem.submenu = edit
        edit.addItem(item("Urungkan", Selector(("undo:")), "z"))
        edit.addItem(item("Ulangi", Selector(("redo:")), "Z"))
        edit.addItem(.separator())
        edit.addItem(item("Potong", #selector(NSText.cut(_:)), "x"))
        edit.addItem(item("Salin", #selector(NSText.copy(_:)), "c"))
        edit.addItem(item("Tempel", #selector(NSText.paste(_:)), "v"))
        edit.addItem(item("Pilih Semua", #selector(NSText.selectAll(_:)), "a"))

        let winItem = NSMenuItem(); main.addItem(winItem)
        let win = NSMenu(title: "Jendela"); winItem.submenu = win
        win.addItem(item("Tutup", #selector(NSWindow.performClose(_:)), "w"))
        win.addItem(item("Minimalkan", #selector(NSWindow.performMiniaturize(_:)), "m"))
        NSApp.windowsMenu = win
        NSApp.mainMenu = main
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
