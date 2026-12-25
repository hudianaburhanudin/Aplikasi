import AVFoundation
import LocalAuthentication
import SwiftUI
import VisionKit
import WebKit

extension Color {
    static let pinus = Color(red: 0.059, green: 0.165, blue: 0.141)
    static let marigold = Color(red: 0.965, green: 0.725, blue: 0.231)
    static let gading = Color(red: 0.953, green: 0.945, blue: 0.890)
}

/// Tombol utama RemoLife: marigold dengan tulisan gelap.
struct TombolUtama: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.font(.headline).foregroundStyle(Color.pinus)
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(Color.marigold.opacity(configuration.isPressed ? 0.8 : 1), in: RoundedRectangle(cornerRadius: 14))
    }
}

@main
struct RemoLifeApp: App {
    var body: some Scene { WindowGroup { LockGate { RootView() }.tint(Color.marigold).preferredColorScheme(.dark) } }
}

/// Alamat yang sah: http(s)://host/#token, atau https://server (masuk dengan email)
func validAddress(_ text: String) -> URL? {
    guard let url = URL(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
          ["http", "https"].contains(url.scheme?.lowercased() ?? ""),
          url.host != nil,
          (url.fragment?.count ?? 0) >= 16 || (url.scheme?.lowercased() == "https" && url.fragment == nil)
    else { return nil }
    return url
}

/// Bila kunci Face ID aktif, isi aplikasi tertutup sampai pemilik iPhone membukanya.
struct LockGate<Content: View>: View {
    @ViewBuilder let content: () -> Content
    @AppStorage("lock") private var lock = false
    @Environment(\.scenePhase) private var phase
    @State private var unlocked = false

    var body: some View {
        ZStack {
            content()
            if lock && !unlocked {
                Color.pinus.ignoresSafeArea()
                Button("Buka dengan Face ID", action: authenticate).buttonStyle(TombolUtama()).frame(maxWidth: 280)
            }
        }
        .onAppear { if lock { authenticate() } else { unlocked = true } }
        .onChange(of: phase) { new in
            if new == .background { unlocked = false }
        }
        .onChange(of: lock) { _ in unlocked = true }
    }

    private func authenticate() {
        LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Membuka RemoLife") { ok, _ in
            DispatchQueue.main.async { unlocked = ok }
        }
    }
}

struct RootView: View {
    @AppStorage("address") private var address = ""
    @AppStorage("lock") private var lock = false
    @State private var typed = ""
    @State private var scanning = false
    @State private var message = ""

    var body: some View {
        ZStack {
            Color.pinus.ignoresSafeArea()
            content
        }
    }

    @ViewBuilder private var content: some View {
        if let url = validAddress(address) {
            RemoteView(url: url) { error in
                message = error
                address = ""
            }
        } else {
            VStack(alignment: .leading, spacing: 18) {
                Text("RemoLife").font(.system(size: 40, weight: .heavy)).foregroundStyle(Color.gading)
                Text("Buka RemoLife di komputer, lalu pindai kode QR yang tampil.").foregroundStyle(Color.gading.opacity(0.75))
                if DataScannerViewController.isSupported {
                    Button("Pindai kode QR") { scanning = true }.buttonStyle(TombolUtama())
                }
                TextField("atau tempel alamat server/QR (https://…)", text: $typed)
                    .textFieldStyle(.roundedBorder)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                Button("Sambungkan") { connect(typed) }
                Toggle("Kunci dengan Face ID", isOn: $lock)
                if !message.isEmpty { Text(message).foregroundStyle(Color.marigold) }
            }
            .frame(maxWidth: 420)
            .padding(28)
            .sheet(isPresented: $scanning) {
                Scanner { code in
                    scanning = false
                    connect(code)
                }
                .ignoresSafeArea()
            }
        }
    }

    private func connect(_ text: String) {
        if validAddress(text) != nil {
            message = ""
            address = text.trimmingCharacters(in: .whitespacesAndNewlines)
        } else {
            message = "Alamat tidak lengkap. Alamat http harus memuat #token."
        }
    }
}

struct Scanner: UIViewControllerRepresentable {
    let found: (String) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let scanner = DataScannerViewController(
            recognizedDataTypes: [.barcode(symbologies: [.qr])], isHighlightingEnabled: true)
        scanner.delegate = context.coordinator
        return scanner
    }

    func updateUIViewController(_ scanner: DataScannerViewController, context: Context) {
        // Meminta izin kamera bila perlu, lalu mulai memindai.
        AVCaptureDevice.requestAccess(for: .video) { ok in
            if ok { DispatchQueue.main.async { try? scanner.startScanning() } }
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator(found: found) }

    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        let found: (String) -> Void
        private var done = false
        init(found: @escaping (String) -> Void) { self.found = found }

        func dataScanner(_ scanner: DataScannerViewController, didAdd added: [RecognizedItem],
                         allItems: [RecognizedItem]) {
            for case .barcode(let code) in added {
                if !done, let text = code.payloadStringValue, validAddress(text) != nil {
                    done = true
                    found(text)
                }
            }
        }
    }
}

/// Menampilkan antarmuka yang dikirim Mac, dengan tombol ganti alamat di Pengaturan.
struct RemoteView: UIViewRepresentable {
    let url: URL
    let leave: (String) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(url: url, leave: leave) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.userContentController.add(context.coordinator, name: "leave")
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.isOpaque = false
        web.backgroundColor = UIColor(Color.pinus)
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.load(URLRequest(url: url, timeoutInterval: 10))
        UIApplication.shared.isIdleTimerDisabled = true
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    static func dismantleUIView(_ web: WKWebView, coordinator: Coordinator) {
        web.configuration.userContentController.removeAllScriptMessageHandlers()
        UIApplication.shared.isIdleTimerDisabled = false
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        let url: URL
        let leave: (String) -> Void
        init(url: URL, leave: @escaping (String) -> Void) {
            self.url = url
            self.leave = leave
        }

        func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
            leave("")
        }

        // Hanya alamat Mac yang boleh dibuka.
        func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let target = action.request.url
            decisionHandler(target?.host == url.host && target?.port == url.port ? .allow : .cancel)
        }

        func webView(_ web: WKWebView, decidePolicyFor response: WKNavigationResponse,
                     decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
            if response.isForMainFrame, let http = response.response as? HTTPURLResponse, http.statusCode >= 400 {
                decisionHandler(.cancel)
                leave("Alamat sudah tidak berlaku. Pindai lagi kode QR di komputer.")
            } else {
                decisionHandler(.allow)
            }
        }

        func webView(_ web: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                     withError error: Error) {
            leave("Tidak bisa tersambung. Cek komputer menyala dan internet tersambung, lalu pindai lagi.")
        }
    }
}
