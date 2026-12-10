import SwiftUI

@main
struct TahfidzApp: App {
    var body: some Scene {
        WindowGroup {
            WebView()
                .ignoresSafeArea()
                .background(Color(red: 0.059, green: 0.059, blue: 0.063).ignoresSafeArea())
                .preferredColorScheme(.dark)
        }
    }
}
