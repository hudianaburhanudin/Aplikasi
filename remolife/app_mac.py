"""RemoLife.app: ikon menu bar yang menjalankan server dan menampilkan kode QR."""
import asyncio, io, os, plistlib, subprocess, sys, threading

import account
import secure
import server
import settings
from tunnel import Tunnel

SUPPORT = os.path.expanduser("~/Library/Application Support/RemoLife")
LOG = os.path.expanduser("~/Library/Logs/RemoLife.log")
PORT = 8765


def serve():
    """Proses anak: server berjalan di thread utama, sama seperti versi Terminal."""
    def watch_parent():
        sys.stdin.buffer.read()  # selesai bila aplikasi menu bar berhenti
        os._exit(0)

    threading.Thread(target=watch_parent, daemon=True).start()
    sys.argv = [sys.argv[0]]
    server.main()


def address(tunnel):
    relay = server.relay_setting()
    if relay:
        return secure.address(*relay)
    tailnet = server.tailscale_ip()
    if tailnet:
        base = f"http://{tailnet}:{PORT}"
    else:
        base = (tunnel and tunnel.url) or f"http://{server.lan_ip()}:{PORT}"
    return f"{base}/#{server.load_token()}"


def qr_page(tunnel):
    import qrcode
    import qrcode.image.svg

    url = address(tunnel)
    if server.relay_setting():
        where = "Lewat server RemoLife: bisa dari mana saja, terenkripsi. Cukup dipindai sekali."
    elif server.tailscale_ip():
        where = "Lewat Tailscale: bisa dari mana saja. Nyalakan juga Tailscale di ponsel. Alamat ini tetap."
    elif tunnel and tunnel.url:
        where = "Bisa dari mana saja, asal ponsel dan Mac tersambung internet."
    else:
        where = "Alamat internet belum tersedia. Untuk sementara, ponsel dan Mac harus satu Wi-Fi."
    svg = io.BytesIO()
    qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage).save(svg)
    svg = svg.getvalue().decode().split("?>", 1)[-1]
    os.makedirs(SUPPORT, mode=0o700, exist_ok=True)
    path = os.path.join(SUPPORT, "qr.html")
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(f"""<!doctype html><meta charset="utf-8"><title>RemoLife</title>
<body style="font:16px system-ui;text-align:center;background:#0f2a24;color:#f3f1e3;padding:24px">
<h1>Pindai dengan kamera ponsel</h1><p>{where}</p>
<div style="width:320px;margin:24px auto;background:#fff;border-radius:24px;padding:12px">{svg.replace('<svg ', '<svg style="width:100%;height:auto" ', 1)}</div>
<p><code>{url}</code></p><p>Siapa pun yang punya alamat ini bisa mengendalikan Mac Anda. Jangan dibagikan.</p>""")
    return path


def ask_permissions():
    """Minta macOS menampilkan dialog izin untuk RemoLife."""
    try:
        from ApplicationServices import AXIsProcessTrustedWithOptions, kAXTrustedCheckOptionPrompt
        from Quartz import CGRequestScreenCaptureAccess

        AXIsProcessTrustedWithOptions({kAXTrustedCheckOptionPrompt: True})
        CGRequestScreenCaptureAccess()
    except Exception as e:
        print("Tidak bisa meminta izin:", e, file=sys.stderr)


def ask_text(question):
    script = ('on run argv\nreturn text returned of (display dialog (item 1 of argv) default answer "" '
              'with title "RemoLife")\nend run')
    out = subprocess.run(["osascript", "-e", script, question], capture_output=True, text=True)
    return out.stdout.strip() or None


LOGIN_ITEM = os.path.expanduser("~/Library/LaunchAgents/id.remolife.app.plist")


def set_open_at_login(on):
    if not on:
        if os.path.exists(LOGIN_ITEM):
            os.remove(LOGIN_ITEM)
        return
    program = [sys.executable] if getattr(sys, "frozen", False) else [sys.executable, os.path.abspath(__file__)]
    os.makedirs(os.path.dirname(LOGIN_ITEM), exist_ok=True)
    with open(LOGIN_ITEM, "wb") as f:
        plistlib.dump({"Label": "id.remolife.app", "ProgramArguments": program, "RunAtLoad": True}, f)


def menu_bar():
    import rumps

    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    log = open(os.open(LOG, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600), "a")
    server.load_token()
    command = [sys.executable, "--serve"] if getattr(sys, "frozen", False) else [sys.executable, __file__, "--serve"]
    def start():
        return subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=log)

    child = start()

    # Dengan Tailscale tidak perlu membuka alamat publik.
    tunnel = None if server.relay_setting() or server.tailscale_ip() else Tunnel(PORT)
    # Mac tidak boleh tidur selama RemoLife berjalan, supaya bisa diakses dari jauh.
    awake = []

    def keep_awake(on):
        while awake:
            awake.pop().terminate()
        if on:
            awake.append(subprocess.Popen(["caffeinate", "-dis", "-w", str(os.getpid())]))

    keep_awake(settings.get("keep_awake"))

    lid = []

    def lid_screen(on):
        while lid:
            lid.pop().terminate()
        if on:
            part = [sys.executable] if getattr(sys, "frozen", False) else [sys.executable, os.path.abspath(__file__)]
            lid.append(subprocess.Popen(part + ["--layar"], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=log))

    lid_screen(settings.get("lid_screen"))

    def show_qr(_=None):
        if child.poll() is not None:
            rumps.alert("RemoLife berhenti", f"Port {PORT} mungkin sedang dipakai. Lihat {LOG}")
            return
        subprocess.run(["open", qr_page(tunnel)])

    def quit_app(_):
        if tunnel:
            tunnel.stop()
        child.terminate()
        lid_screen(False)
        rumps.quit_application()

    def sign_in(_):
        relay = server.relay_setting()
        if not relay:
            rumps.alert("RemoLife", "Server penghubung belum diatur. Lihat panduan relay.")
            return
        try:
            rumps.alert("RemoLife", asyncio.run(account.login(relay[0], ask_text)))
        except OSError as e:
            rumps.alert("RemoLife", f"Server tidak terjangkau: {e}")

    def toggle(title, name, after=None):
        def flip(item):
            settings.put(name, not item.state)
            item.state = settings.get(name)
            if after:
                after(item.state)

        item = rumps.MenuItem(title, callback=flip)
        item.state = settings.get(name)
        return item

    def login_item(item):
        set_open_at_login(not item.state)
        item.state = os.path.exists(LOGIN_ITEM)

    def choose_folder(_):
        out = subprocess.run(["osascript", "-e", 'POSIX path of (choose folder with prompt "Simpan berkas dari ponsel di:")'],
                             capture_output=True, text=True)
        if out.stdout.strip():
            settings.put("save_dir", out.stdout.strip())

    def reset_pairing(_):
        nonlocal child
        if rumps.alert("Reset pairing", "Semua ponsel diputus dan harus memindai lagi.", ok="Reset", cancel="Batal") != 1:
            return
        server.load_token(reset=True)
        secure.load_key(reset=True)
        child.terminate()
        child.wait(timeout=5)
        child = start()
        rumps.Timer(lambda t: (t.stop(), show_qr()), 1.5).start()

    def check_permissions(_):
        have = server.permissions()
        mark = lambda ok: "✓ diizinkan" if ok else "✗ belum"
        if rumps.alert("Izin RemoLife", f"Rekam layar: {mark(have['screen'])}\nAksesibilitas: {mark(have['access'])}",
                       ok="Tutup", cancel="Minta izin") == 0:
            ask_permissions()

    startup = rumps.MenuItem("Buka saat login", callback=login_item)
    startup.state = os.path.exists(LOGIN_ITEM)

    app = rumps.App("RemoLife", title="⌨︎ RemoLife", quit_button=None)
    app.menu = [rumps.MenuItem("Tampilkan kode QR", callback=show_qr),
                rumps.MenuItem("Masuk dengan email", callback=sign_in),
                None,
                toggle("Izinkan kendali dari ponsel", "allow_input"),
                toggle("Bagikan papan klip", "clipboard"),
                toggle("Terima foto dan berkas", "receive_files"),
                rumps.MenuItem("Pilih folder simpan…", callback=choose_folder),
                None,
                toggle("Jaga Mac tetap terjaga", "keep_awake", keep_awake),
                toggle("Tetap tampil saat MacBook ditutup", "lid_screen", lid_screen),
                startup,
                None,
                rumps.MenuItem("Cek izin…", callback=check_permissions),
                rumps.MenuItem("Reset pairing…", callback=reset_pairing),
                rumps.MenuItem("Keluar", callback=quit_app)]

    waited = []

    def first_run(timer):
        waited.append(1)
        if len(waited) == 1:
            ask_permissions()
        if not tunnel or tunnel.url or tunnel.failed or len(waited) >= 100:
            timer.stop()
            show_qr()

    rumps.Timer(first_run, 1).start()
    app.run()


if __name__ == "__main__":
    # Tanpa ini pbcopy/pbpaste merusak huruf non-Latin di dalam .app.
    os.environ.setdefault("LANG", "en_US.UTF-8")
    if "--layar" in sys.argv:
        import layar_virtual
        layar_virtual.main()
    elif "--serve" in sys.argv:
        serve()
    else:
        menu_bar()
