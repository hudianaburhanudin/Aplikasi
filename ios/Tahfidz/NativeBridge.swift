import AVFoundation
import SystemConfiguration
import Speech
import UIKit
import WebKit

/// Menerima pesan dari JavaScript (`webkit.messageHandlers.native`):
///  - {cmd:"start", lang:"ar-SA"}  mulai pengenalan ucapan bawaan iOS
///  - {cmd:"stop"}                 hentikan
///  - {cmd:"haptic", kind:"error"|"success"}
final class NativeBridge: NSObject, WKScriptMessageHandler {
    weak var webView: WKWebView?

    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var active = false
    private var sessionId = 0   // mengabaikan callback sesi lama yang tiba terlambat

    // MARK: pesan dari JS
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
        switch cmd {
        case "start": start(lang: body["lang"] as? String ?? "ar-SA")
        case "stop": stop(notify: true)
        case "haptic": haptic(kind: body["kind"] as? String ?? "error")
        default: break
        }
    }

    // MARK: pengenalan ucapan
    private func start(lang: String) {
        stop(notify: false)
        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            DispatchQueue.main.async {
                guard let self = self else { return }
                guard status == .authorized else { self.fail("not-allowed"); return }
                self.requestMic { granted in
                    granted ? self.begin(lang: lang) : self.fail("not-allowed")
                }
            }
        }
    }

    private func requestMic(_ done: @escaping (Bool) -> Void) {
        if #available(iOS 17.0, *) {
            AVAudioApplication.requestRecordPermission { ok in DispatchQueue.main.async { done(ok) } }
        } else {
            AVAudioSession.sharedInstance().requestRecordPermission { ok in DispatchQueue.main.async { done(ok) } }
        }
    }

    private func begin(lang: String) {
        guard let rec = SFSpeechRecognizer(locale: Locale(identifier: lang)), rec.isAvailable else {
            fail("service-not-allowed"); return
        }
        recognizer = rec
        do {
            let s = AVAudioSession.sharedInstance()
            try s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth])
            try s.setActive(true, options: .notifyOthersOnDeactivation)
        } catch { fail("audio-capture"); return }

        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        // Tidak dipaksa di perangkat: pengenalan server Apple untuk Arab lebih akurat. Bila offline, jatuh ke di-perangkat.
        if !NativeBridge.isOnline() && rec.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true }
        request = req

        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        input.removeTap(onBus: 0)
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak req] buffer, _ in
            req?.append(buffer)
        }
        engine.prepare()
        do { try engine.start() } catch { fail("audio-capture"); return }

        active = true
        sessionId += 1
        let sid = sessionId
        UIApplication.shared.isIdleTimerDisabled = true   // layar tetap menyala saat melafalkan

        task = rec.recognitionTask(with: req) { [weak self] result, error in
            guard let self = self else { return }
            DispatchQueue.main.async {
                guard self.active, sid == self.sessionId else { return }
                if let r = result {
                    self.js("window.__nativeSpeech&&window.__nativeSpeech._result(\(self.quote(r.bestTranscription.formattedString)),\(r.isFinal ? "true" : "false"))")
                }
                if error != nil || (result?.isFinal ?? false) { self.finish(emitEnd: true) }
            }
        }
    }

    private func stop(notify: Bool) {
        if active { finish(emitEnd: notify) }
    }

    private func finish(emitEnd: Bool) {
        active = false
        if engine.isRunning { engine.stop() }
        engine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        task?.cancel()
        request = nil; task = nil
        UIApplication.shared.isIdleTimerDisabled = false
        if emitEnd { js("window.__nativeSpeech&&window.__nativeSpeech._end()") }
    }

    /// Kesalahan lalu akhir, sama seperti urutan di Chrome.
    private func fail(_ code: String) {
        js("window.__nativeSpeech&&window.__nativeSpeech._error(\(quote(code)))")
        finish(emitEnd: true)
    }

    // MARK: haptik
    private func haptic(kind: String) {
        let g = UINotificationFeedbackGenerator()
        g.notificationOccurred(kind == "success" ? .success : .error)
    }

    // MARK: util
    private static func isOnline() -> Bool {
        // Pemeriksaan sederhana: bila tak ada koneksi, SFSpeechRecognizer server pasti gagal.
        var addr = sockaddr_in(); addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size); addr.sin_family = sa_family_t(AF_INET)
        guard let r = withUnsafePointer(to: &addr, { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { SCNetworkReachabilityCreateWithAddress(nil, $0) } }) else { return true }
        var flags = SCNetworkReachabilityFlags()
        guard SCNetworkReachabilityGetFlags(r, &flags) else { return true }
        return flags.contains(.reachable) && !flags.contains(.connectionRequired)
    }

    private func js(_ code: String) {
        DispatchQueue.main.async { self.webView?.evaluateJavaScript(code, completionHandler: nil) }
    }

    private func quote(_ s: String) -> String {
        if let d = try? JSONEncoder().encode(s), let str = String(data: d, encoding: .utf8) { return str }
        return "\"\""
    }
}
