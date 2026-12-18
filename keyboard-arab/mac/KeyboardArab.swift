// Keyboard Arab — aplikasi menu bar Mac.
// Menerima ketikan dari halaman web di iPad (satu Wi-Fi) dan mengetikkannya ke aplikasi yang aktif di Mac.
import Cocoa
import Network
import CoreImage
import ServiceManagement

let PORT: UInt16 = 8765

// MARK: - PIN (tetap, dibuat sekali)
let PIN: String = {
    let d = UserDefaults.standard
    if let p = d.string(forKey: "pin") { return p }
    let p = String(Int.random(in: 1000...9999))
    d.set(p, forKey: "pin")
    return p
}()

// MARK: - Alamat
func macHostName() -> String {
    var h = ProcessInfo.processInfo.hostName
    if !h.contains(".") { h += ".local" }
    return h
}
func lanIPv4() -> String? {
    var ifaddr: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&ifaddr) == 0, let first = ifaddr else { return nil }
    defer { freeifaddrs(ifaddr) }
    var p: UnsafeMutablePointer<ifaddrs>? = first
    while let cur = p {
        let ifa = cur.pointee
        if let addr = ifa.ifa_addr, addr.pointee.sa_family == UInt8(AF_INET),
           (Int32(ifa.ifa_flags) & IFF_UP) != 0, (Int32(ifa.ifa_flags) & IFF_LOOPBACK) == 0,
           String(cString: ifa.ifa_name).hasPrefix("en") {
            var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            getnameinfo(addr, socklen_t(addr.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST)
            return String(cString: host)
        }
        p = ifa.ifa_next
    }
    return nil
}
var baseURL: String { "http://\(macHostName()):\(PORT)" }
var pairURL: String { "\(baseURL)/?pin=\(PIN)" }

// MARK: - Izin Aksesibilitas
enum Access {
    static var trusted: Bool { AXIsProcessTrusted() }
    @discardableResult static func prompt() -> Bool {
        let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
        return AXIsProcessTrustedWithOptions(opts)
    }
    static func openSettings() {
        if let u = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") {
            NSWorkspace.shared.open(u)
        }
    }
}

// MARK: - Mengetik
enum Typer {
    static let queue = DispatchQueue(label: "keyboard-arab.typer")
    static let keyCodes: [String: CGKeyCode] = [
        "backspace": 51, "enter": 36, "tab": 48, "escape": 53,
        "left": 123, "right": 124, "down": 125, "up": 126, "delete": 117, "home": 115, "end": 119,
    ]

    static func type(_ text: String) {
        queue.async {
            let src = CGEventSource(stateID: .hidSystemState)
            let units = Array(text.utf16)
            var i = 0
            while i < units.count {
                let chunk = Array(units[i..<min(i + 16, units.count)])
                for down in [true, false] {
                    if let e = CGEvent(keyboardEventSource: src, virtualKey: 0, keyDown: down) {
                        e.flags = []
                        e.keyboardSetUnicodeString(stringLength: chunk.count, unicodeString: chunk)
                        e.post(tap: .cghidEventTap)
                    }
                }
                i += 16
            }
        }
    }

    static func press(_ name: String, times: Int) {
        guard let code = keyCodes[name] else { return }
        let n = max(1, min(times, 50))
        queue.async {
            let src = CGEventSource(stateID: .hidSystemState)
            for _ in 0..<n {
                for down in [true, false] {
                    if let e = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: down) {
                        e.flags = []
                        e.post(tap: .cghidEventTap)
                    }
                }
            }
        }
    }
}

// MARK: - Server HTTP kecil
func resource(_ name: String) -> Data? {
    let parts = name.split(separator: ".", maxSplits: 1).map(String.init)
    guard parts.count == 2, let url = Bundle.main.url(forResource: parts[0], withExtension: parts[1]) else { return nil }
    return try? Data(contentsOf: url)
}
func jsonData(_ o: Any) -> Data { (try? JSONSerialization.data(withJSONObject: o)) ?? Data() }

final class Server {
    var listener: NWListener?
    var onFail: ((String) -> Void)?

    func start() throws {
        let l = try NWListener(using: .tcp, on: NWEndpoint.Port(rawValue: PORT)!)
        l.service = NWListener.Service(name: "Keyboard Arab", type: "_http._tcp")
        l.newConnectionHandler = { [weak self] c in self?.accept(c) }
        l.stateUpdateHandler = { [weak self] st in
            if case .failed(let e) = st { self?.onFail?("\(e)") }
        }
        l.start(queue: .global())
        listener = l
    }

    func accept(_ c: NWConnection) {
        c.start(queue: .global())
        receive(c, Data())
    }

    func receive(_ c: NWConnection, _ acc: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, done, err in
            guard let self = self else { return }
            var buf = acc
            if let d = data { buf.append(d) }
            if let (method, path, body) = self.parse(buf) {
                let (status, type, payload) = self.route(method, path, body)
                self.reply(c, status, type, payload)
            } else if done || err != nil || buf.count > 200_000 {
                c.cancel()
            } else {
                self.receive(c, buf)
            }
        }
    }

    // Mengembalikan nil bila permintaan belum lengkap.
    func parse(_ buf: Data) -> (String, String, Data)? {
        guard let sep = buf.range(of: Data("\r\n\r\n".utf8)) else { return nil }
        let head = String(decoding: buf[..<sep.lowerBound], as: UTF8.self)
        let lines = head.components(separatedBy: "\r\n")
        let rl = lines[0].split(separator: " ")
        guard rl.count >= 2 else { return nil }
        var len = 0
        for l in lines.dropFirst() where l.lowercased().hasPrefix("content-length:") {
            len = Int(l.dropFirst("content-length:".count).trimmingCharacters(in: .whitespaces)) ?? 0
        }
        let body = buf[sep.upperBound...]
        if body.count < len { return nil }
        return (String(rl[0]), String(rl[1]), Data(body.prefix(len)))
    }

    func route(_ method: String, _ rawPath: String, _ body: Data) -> (Int, String, Data) {
        let comps = URLComponents(string: "http://x" + rawPath)
        let path = comps?.path ?? "/"
        let query = comps?.queryItems ?? []
        let err = Access.trusted ? "" : "accessibility"

        switch (method, path) {
        case ("GET", "/"), ("GET", "/index.html"):
            return (200, "text/html; charset=utf-8", resource("index.html") ?? Data("index.html hilang".utf8))
        case ("GET", "/manifest.webmanifest"):
            let m: [String: Any] = [
                "name": "Keyboard Arab", "short_name": "Keyboard Arab",
                "start_url": "/?pin=\(PIN)", "scope": "/", "display": "standalone",
                "background_color": "#1c1c1e", "theme_color": "#1c1c1e", "orientation": "landscape",
                "icons": [["src": "/icon-192.png", "sizes": "192x192", "type": "image/png"],
                          ["src": "/icon-512.png", "sizes": "512x512", "type": "image/png"]],
            ]
            return (200, "application/manifest+json", jsonData(m))
        case ("GET", "/icon-180.png"), ("GET", "/icon-192.png"):
            return (200, "image/png", resource("icon-180.png") ?? Data())
        case ("GET", "/icon-512.png"):
            return (200, "image/png", resource("icon-512.png") ?? Data())
        case ("GET", "/ping"):
            let ok = query.first(where: { $0.name == "pin" })?.value == PIN
            return (ok ? 200 : 401, "application/json", jsonData(["ok": ok, "error": ok ? err : "pin"]))
        case ("POST", "/send"):
            guard let obj = (try? JSONSerialization.jsonObject(with: body)) as? [String: Any] else {
                return (400, "application/json", jsonData(["ok": false]))
            }
            guard (obj["pin"] as? String) == PIN else {
                return (401, "application/json", jsonData(["ok": false, "error": "pin"]))
            }
            if let t = obj["text"] as? String, !t.isEmpty, t.count <= 500 {
                Typer.type(t)
            } else if let k = obj["key"] as? String {
                Typer.press(k, times: obj["times"] as? Int ?? 1)
            }
            return (200, "application/json", jsonData(["ok": true, "error": err]))
        default:
            return (404, "text/plain", Data("not found".utf8))
        }
    }

    func reply(_ c: NWConnection, _ status: Int, _ type: String, _ body: Data) {
        let text = [200: "OK", 400: "Bad Request", 401: "Unauthorized", 404: "Not Found"][status] ?? "OK"
        var head = "HTTP/1.1 \(status) \(text)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\n"
        head += "Cache-Control: no-store\r\nConnection: close\r\n\r\n"
        var out = Data(head.utf8)
        out.append(body)
        c.send(content: out, completion: .contentProcessed { _ in c.cancel() })
    }
}

// MARK: - Kode QR
func qrImage(_ s: String, side: CGFloat) -> NSImage? {
    guard let f = CIFilter(name: "CIQRCodeGenerator") else { return nil }
    f.setValue(Data(s.utf8), forKey: "inputMessage")
    f.setValue("M", forKey: "inputCorrectionLevel")
    guard let out = f.outputImage else { return nil }
    let scale = max(1, floor(side / out.extent.width))
    let scaled = out.samplingNearest().transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    let rep = NSCIImageRep(ciImage: scaled)
    let img = NSImage(size: rep.size)
    img.addRepresentation(rep)
    return img
}

// MARK: - Aplikasi
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    var item: NSStatusItem!
    var qrWindow: NSWindow?
    let server = Server()

    func applicationDidFinishLaunching(_ n: Notification) {
        let id = Bundle.main.bundleIdentifier ?? ""
        if NSRunningApplication.runningApplications(withBundleIdentifier: id).count > 1 {
            NSApp.terminate(nil); return
        }
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.button?.title = "ع"
        item.button?.font = NSFont.systemFont(ofSize: 17, weight: .semibold)
        let menu = NSMenu()
        menu.delegate = self
        item.menu = menu

        server.onFail = { [weak self] e in
            DispatchQueue.main.async { self?.alert("Server tidak bisa jalan", "Port \(PORT) mungkin dipakai program lain.\n\(e)"); NSApp.terminate(nil) }
        }
        do { try server.start() } catch {
            alert("Server tidak bisa jalan", "\(error)"); NSApp.terminate(nil); return
        }

        Access.prompt()
        if !UserDefaults.standard.bool(forKey: "introShown") {
            UserDefaults.standard.set(true, forKey: "introShown")
            showQR()
        }
    }

    func alert(_ title: String, _ text: String) {
        NSApp.activate(ignoringOtherApps: true)
        let a = NSAlert(); a.messageText = title; a.informativeText = text; a.runModal()
    }

    // Menu dibangun ulang setiap dibuka agar status selalu terbaru.
    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        func info(_ t: String) { let i = NSMenuItem(title: t, action: nil, keyEquivalent: ""); i.isEnabled = false; menu.addItem(i) }
        func act(_ t: String, _ s: Selector, on: Bool = false) {
            let i = NSMenuItem(title: t, action: s, keyEquivalent: ""); i.target = self; i.state = on ? .on : .off; menu.addItem(i)
        }
        info("Alamat: \(baseURL)")
        info(Access.trusted ? "Izin Aksesibilitas: aktif ✓" : "Izin Aksesibilitas: BELUM diizinkan ✗")
        menu.addItem(.separator())
        act("Tampilkan kode QR untuk iPad…", #selector(showQR))
        act("Salin alamat lengkap", #selector(copyURL))
        if !Access.trusted { act("Buka pengaturan Aksesibilitas…", #selector(openAccess)) }
        menu.addItem(.separator())
        act("Jalankan otomatis saat Mac menyala", #selector(toggleLogin), on: SMAppService.mainApp.status == .enabled)
        menu.addItem(.separator())
        act("Keluar", #selector(quit))
    }

    @objc func showQR() {
        qrWindow?.close()
        let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 420, height: 560),
                         styleMask: [.titled, .closable], backing: .buffered, defer: false)
        w.title = "Keyboard Arab — sambungkan iPad"
        w.isReleasedWhenClosed = false

        func label(_ t: String, bold: Bool = false, size: CGFloat = 13) -> NSTextField {
            let l = NSTextField(wrappingLabelWithString: t)
            l.font = bold ? .boldSystemFont(ofSize: size) : .systemFont(ofSize: size)
            l.alignment = .center
            l.isSelectable = true
            l.preferredMaxLayoutWidth = 370
            return l
        }
        let iv = NSImageView(image: qrImage(pairURL, side: 260) ?? NSImage())
        iv.imageScaling = .scaleProportionallyUpOrDown
        iv.widthAnchor.constraint(equalToConstant: 260).isActive = true
        iv.heightAnchor.constraint(equalToConstant: 260).isActive = true

        var fallback = pairURL
        if let ip = lanIPv4() { fallback += "\n(atau http://\(ip):\(PORT)/?pin=\(PIN))" }

        let stack = NSStackView(views: [
            label("Sambungkan iPad (cukup sekali)", bold: true, size: 17),
            iv,
            label("1. Buka Kamera iPad, arahkan ke kode ini, ketuk tautannya.\n2. Di Safari: ikon Bagikan → Tambah ke Layar Utama.\n3. Selesai. Selanjutnya cukup ketuk ikon di iPad.\n\nPastikan Mac dan iPad satu Wi-Fi."),
            label(fallback, size: 11),
        ])
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 14
        stack.edgeInsets = NSEdgeInsets(top: 20, left: 20, bottom: 20, right: 20)
        w.contentView = stack
        w.setContentSize(stack.fittingSize)
        w.center()
        NSApp.activate(ignoringOtherApps: true)
        w.makeKeyAndOrderFront(nil)
        qrWindow = w
    }

    @objc func copyURL() {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(pairURL, forType: .string)
    }
    @objc func openAccess() { Access.openSettings() }
    @objc func toggleLogin() {
        let s = SMAppService.mainApp
        do { if s.status == .enabled { try s.unregister() } else { try s.register() } }
        catch { alert("Tidak bisa mengubah pengaturan", "\(error.localizedDescription)") }
    }
    @objc func quit() { NSApp.terminate(nil) }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
