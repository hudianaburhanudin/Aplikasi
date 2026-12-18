import Cocoa

// Tetap On — aplikasi menu bar: MacBook tetap menyala saat layar ditutup,
// otomatis berhenti kalau Mac mulai panas.

let sudoersPath = "/etc/sudoers.d/tetap-on"
let defaults = UserDefaults.standard

@discardableResult
func run(_ path: String, _ args: [String]) -> (status: Int32, out: String) {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: path)
    p.arguments = args
    let pipe = Pipe()
    p.standardOutput = pipe
    p.standardError = pipe
    do { try p.run() } catch { return (-1, "") }
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    p.waitUntilExit()
    return (p.terminationStatus, String(data: data, encoding: .utf8) ?? "")
}

func notify(_ text: String) {
    let esc = text.replacingOccurrences(of: "\"", with: "'")
    run("/usr/bin/osascript", ["-e", "display notification \"\(esc)\" with title \"Tetap On\""])
}

/// Sekali saja minta password admin supaya pmset bisa dijalankan tanpa password
/// (hanya dua perintah pmset persis, bukan akses sudo penuh).
func installSudoers() -> Bool {
    let user = NSUserName()
    guard user.range(of: "^[A-Za-z0-9._-]+$", options: .regularExpression) != nil else { return false }
    let rule = "\(user) ALL=(root) NOPASSWD: /usr/bin/pmset -a disablesleep 1, /usr/bin/pmset -a disablesleep 0"
    let tmp = sudoersPath + ".tmp"
    let sh = "printf '%s\\n' '\(rule)' > \(tmp) && chmod 440 \(tmp) && /usr/sbin/visudo -cf \(tmp) && mv \(tmp) \(sudoersPath) || (rm -f \(tmp); exit 1)"
    let script = "do shell script \"\(sh.replacingOccurrences(of: "\\", with: "\\\\"))\" with administrator privileges"
    return run("/usr/bin/osascript", ["-e", script]).status == 0
}

func setSleepDisabled(_ on: Bool) -> Bool {
    let v = on ? "1" : "0"
    if run("/usr/bin/sudo", ["-n", "/usr/bin/pmset", "-a", "disablesleep", v]).status == 0 { return true }
    guard installSudoers() else { return false }
    return run("/usr/bin/sudo", ["-n", "/usr/bin/pmset", "-a", "disablesleep", v]).status == 0
}

func isSleepDisabled() -> Bool {
    run("/usr/bin/pmset", ["-g"]).out
        .split(separator: "\n")
        .contains { $0.contains("SleepDisabled") && $0.trimmingCharacters(in: .whitespaces).hasSuffix("1") }
}

/// Suhu baterai dalam °C (nil kalau tidak terbaca).
func batteryTemp() -> Double? {
    let out = run("/usr/sbin/ioreg", ["-rn", "AppleSmartBattery"]).out
    guard let r = out.range(of: "\"Temperature\" = [0-9]+", options: .regularExpression),
          let n = Double(out[r].split(separator: "=").last!.trimmingCharacters(in: .whitespaces))
    else { return nil }
    return n / 100.0
}

final class App: NSObject, NSApplicationDelegate {
    let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    var timer: Timer?
    var limit: Double { let v = defaults.double(forKey: "limit"); return v == 0 ? 40 : v }
    var active = false

    func applicationDidFinishLaunching(_ n: Notification) {
        _ = setSleepDisabled(false) // mulai dari kondisi normal
        timer = Timer.scheduledTimer(withTimeInterval: 15, repeats: true) { [weak self] _ in self?.check() }
        refresh()
    }

    func applicationWillTerminate(_ n: Notification) {
        if active { _ = setSleepDisabled(false) }
    }

    func tooHot() -> String? {
        let s = ProcessInfo.processInfo.thermalState
        if s == .serious || s == .critical { return "Mac mulai panas (status termal tinggi)" }
        if let t = batteryTemp(), t >= limit { return String(format: "Suhu baterai %.1f°C (batas %.0f°C)", t, limit) }
        return nil
    }

    func check() {
        if active, let why = tooHot() {
            _ = setSleepDisabled(false)
            active = false
            notify("Dimatikan: \(why). Mac boleh tidur lagi.")
        }
        refresh()
    }

    @objc func toggle() {
        if active {
            _ = setSleepDisabled(false); active = false
        } else if let why = tooHot() {
            notify("Tidak diaktifkan: \(why).")
        } else if setSleepDisabled(true) {
            active = true
        } else {
            notify("Gagal mengaktifkan (password admin dibutuhkan).")
        }
        refresh()
    }

    @objc func pickLimit(_ s: NSMenuItem) { defaults.set(Double(s.tag), forKey: "limit"); refresh() }
    @objc func quit() { NSApp.terminate(nil) }

    func refresh() {
        let sym = active ? "laptopcomputer" : "laptopcomputer"
        if let img = NSImage(systemSymbolName: active ? "bolt.fill" : sym, accessibilityDescription: "Tetap On")
            ?? NSImage(systemSymbolName: "laptopcomputer", accessibilityDescription: "Tetap On") {
            img.isTemplate = true
            item.button?.image = img
            item.button?.title = ""
        } else { item.button?.title = active ? "ON" : "off" }

        let m = NSMenu()
        let t = batteryTemp().map { String(format: "%.1f°C", $0) } ?? "?"
        m.addItem(withTitle: active ? "Aktif — tutup layar tetap menyala" : "Mati — tidur normal", action: nil, keyEquivalent: "")
        m.addItem(withTitle: "Suhu baterai: \(t)", action: nil, keyEquivalent: "")
        m.addItem(.separator())
        let tg = m.addItem(withTitle: active ? "Matikan" : "Aktifkan", action: #selector(toggle), keyEquivalent: "")
        tg.target = self
        let sub = NSMenu()
        for d in [38, 40, 42, 45] {
            let i = sub.addItem(withTitle: "\(d)°C", action: #selector(pickLimit(_:)), keyEquivalent: "")
            i.tag = d; i.target = self
            i.state = Double(d) == limit ? .on : .off
        }
        let li = NSMenuItem(title: "Berhenti otomatis di atas", action: nil, keyEquivalent: "")
        li.submenu = sub
        m.addItem(li)
        m.addItem(.separator())
        m.addItem(withTitle: "Keluar", action: #selector(quit), keyEquivalent: "q").target = self
        item.menu = m
    }
}

let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
