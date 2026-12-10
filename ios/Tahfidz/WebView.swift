import SwiftUI
import UIKit
import WebKit

/// Membungkus tampilan web (tahfidz.html di dalam bundel) dalam WKWebView.
/// Origin `app://localhost` memberi localStorage yang tetap tersimpan antar peluncuran.
struct WebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(AppSchemeHandler(), forURLScheme: "app")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        let ucc = WKUserContentController()
        ucc.add(context.coordinator.bridge, name: "native")
        ucc.addUserScript(WKUserScript(source: NativeScripts.speechPolyfill,
                                       injectionTime: .atDocumentStart,
                                       forMainFrameOnly: true))
        ucc.addUserScript(WKUserScript(source: NativeScripts.noSelectCSS,
                                       injectionTime: .atDocumentEnd,
                                       forMainFrameOnly: true))
        config.userContentController = ucc

        let wv = WKWebView(frame: .zero, configuration: config)
        let bg = UIColor(red: 0.059, green: 0.059, blue: 0.063, alpha: 1)
        wv.isOpaque = false
        wv.backgroundColor = bg
        wv.scrollView.backgroundColor = bg
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.scrollView.bounces = false
        wv.allowsBackForwardNavigationGestures = false
        wv.uiDelegate = context.coordinator
        context.coordinator.bridge.webView = wv

        wv.load(URLRequest(url: URL(string: "app://localhost/tahfidz.html")!))
        return wv
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKUIDelegate {
        let bridge = NativeBridge()

        // confirm()/alert() JavaScript tidak tampil di WKWebView kecuali diteruskan ke UIKit.
        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            present(message: message, confirm: true, completion: completionHandler)
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            present(message: message, confirm: false) { _ in completionHandler() }
        }

        private func present(message: String, confirm: Bool, completion: @escaping (Bool) -> Void) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            if confirm { alert.addAction(UIAlertAction(title: "Batal", style: .cancel) { _ in completion(false) }) }
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completion(true) })
            let root = UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .flatMap { $0.windows }
                .first { $0.isKeyWindow }?.rootViewController
            var top = root
            while let p = top?.presentedViewController { top = p }
            if let top = top { top.present(alert, animated: true) } else { completion(false) }
        }
    }
}

/// Menyajikan berkas dari bundel lewat skema `app://`.
final class AppSchemeHandler: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL)); return
        }
        var name = url.path
        if name.hasPrefix("/") { name.removeFirst() }
        if name.isEmpty { name = "tahfidz.html" }
        let ns = name as NSString
        let base = ns.deletingPathExtension, ext = ns.pathExtension

        guard let file = Bundle.main.url(forResource: base, withExtension: ext.isEmpty ? nil : ext),
              let data = try? Data(contentsOf: file) else {
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1",
                                    headerFields: ["Content-Length": "0"])!
            urlSchemeTask.didReceive(r); urlSchemeTask.didFinish(); return
        }
        let mime: String
        switch ext.lowercased() {
        case "html": mime = "text/html; charset=utf-8"
        case "png": mime = "image/png"
        case "svg": mime = "image/svg+xml"
        case "json", "webmanifest": mime = "application/manifest+json"
        case "js": mime = "text/javascript; charset=utf-8"
        default: mime = "application/octet-stream"
        }
        let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                headerFields: ["Content-Type": mime,
                                               "Content-Length": String(data.count),
                                               "Cache-Control": "no-cache"])!
        urlSchemeTask.didReceive(r)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
}

enum NativeScripts {
    /// Menggantikan Web Speech API (tidak tersedia di WKWebView) dengan jembatan ke SFSpeechRecognizer.
    static let speechPolyfill = """
    (function(){
      if (window.__nativeSpeech) return;
      var cur = null;
      function post(m){ window.webkit.messageHandlers.native.postMessage(m); }
      function NativeSpeechRecognition(){ this.lang="ar-SA"; this.continuous=true; this.interimResults=true; this.maxAlternatives=1; }
      NativeSpeechRecognition.prototype.start = function(){ cur=this; post({cmd:"start", lang:this.lang}); };
      NativeSpeechRecognition.prototype.stop = function(){ post({cmd:"stop"}); };
      NativeSpeechRecognition.prototype.abort = function(){ post({cmd:"stop"}); };
      window.SpeechRecognition = window.webkitSpeechRecognition = NativeSpeechRecognition;
      window.__isNativeApp = true;
      window.__nativeSpeech = {
        _result: function(t, f){
          if (cur && cur.onresult) {
            var alt = [{transcript:t, confidence:1}]; alt.isFinal = f;
            cur.onresult({resultIndex:0, results:[alt]});
          }
        },
        _error: function(code){ if (cur && cur.onerror) cur.onerror({error:code}); },
        _start: function(){ if (cur && cur.onstart) cur.onstart(); },
        _end: function(){ if (cur && cur.onend) cur.onend(); }
      };
    })();
    """

    static let noSelectCSS = """
    (function(){
      var s=document.createElement('style');
      s.textContent='*{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}input,textarea{-webkit-user-select:text;user-select:text}';
      document.head.appendChild(s);
    })();
    """
}
