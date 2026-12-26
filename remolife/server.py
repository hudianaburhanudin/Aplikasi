#!/usr/bin/env python3
"""RemoLife: lihat dan kendalikan komputer ini dari ponsel lewat peramban."""
import argparse, asyncio, atexit, base64, hashlib, hmac, io, ipaddress, json, os, re, secrets, socket, subprocess, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit

import mss
import pyperclip
from aiohttp import WSMsgType, web
from PIL import Image
from pynput.keyboard import Controller as Keyboard, Key, KeyCode
from pynput.mouse import Button, Controller as Mouse

import account
import secure
import settings
from tunnel import Tunnel

HERE = Path(__file__).resolve().parent
CONFIG = Path.home() / ".remolife-token"
MAX_UPLOAD = 200 * 1024 * 1024
LOCK_DELAY = 60  # detik setelah ponsel terputus

mouse, keyboard = Mouse(), Keyboard()
# mss tidak aman dipakai lintas thread, jadi semua tangkapan layar di satu thread.
capture_thread = ThreadPoolExecutor(max_workers=1)
_sct, _sct_at = None, 0

KEYS = {n: getattr(Key, n) for n in (
    "enter esc tab backspace delete space up down left right home end page_up page_down "
    "shift ctrl alt cmd f1 f2 f3 f4 f5 f6 f7 f8 f9 f10 f11 f12").split()}
for n in ("media_play_pause", "media_volume_up", "media_volume_down", "media_volume_mute",
          "media_next", "media_previous"):
    if hasattr(Key, n):
        KEYS[n] = getattr(Key, n)
MODS = ("ctrl", "alt", "shift", "cmd")
BUTTONS = {"left": Button.left, "right": Button.right, "middle": Button.middle}


def load_token(reset=False):
    if not reset and CONFIG.exists():
        token = CONFIG.read_text().strip()
        if len(token) >= 16:
            return token
    token = secrets.token_urlsafe(18)
    fd = os.open(CONFIG, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(token)
    return token


class NoScreen(Exception):
    """Tidak ada layar aktif, mis. tutup laptop tertutup."""


def sct():
    """mss mengingat daftar layar; di Mac daftar itu berubah saat tutup laptop dibuka atau ditutup."""
    global _sct, _sct_at
    if _sct is None or sys.platform == "darwin" and time.monotonic() - _sct_at > 2:
        _sct_at = time.monotonic()
        _sct = getattr(mss, "MSS", None) and mss.MSS() or mss.mss()
    return _sct


def forget_screens():
    global _sct
    _sct = None


def monitors():
    return [dict(m) for m in sct().monitors[1:]]


def grab(index, max_width, quality, last_hash):
    """Kembalikan (monitor, jpeg atau None bila layar tidak berubah, hash)."""
    mons = sct().monitors[1:]
    if not mons:
        raise NoScreen("Layar komputer mati. Buka tutup laptop atau nyalakan monitornya.")
    mon = dict(mons[index if 0 <= index < len(mons) else 0])
    shot = sct().grab(mon)
    digest = hashlib.blake2b(shot.bgra, digest_size=12).digest() + bytes([quality]) + max_width.to_bytes(2, "big")
    if digest == last_hash:
        return mon, None, digest
    img = Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")
    if img.width > max_width:
        img = img.resize((max_width, round(img.height * max_width / img.width)), Image.BILINEAR)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality)
    return mon, buf.getvalue(), digest


def clamp(value, low, high):
    return max(low, min(high, value))


class Session:
    """Status satu ponsel yang tersambung."""

    def __init__(self):
        self.monitor, self.width, self.quality = 0, 1280, 60
        self.mon = None
        self.held_keys, self.held_buttons = set(), set()
        self.upload = None  # berkas yang sedang diterima lewat server penghubung
        self.ack = asyncio.Event()
        self.ack.set()

    def release(self):
        for b in list(self.held_buttons):
            mouse.release(BUTTONS[b])
        for k in list(self.held_keys):
            keyboard.release(KEYS[k])
        self.held_buttons.clear()
        self.held_keys.clear()

    def handle(self, m):
        t = m.get("t")
        if t in ("move", "pos", "click", "down", "up", "scroll", "text", "key") and not settings.get("allow_input"):
            return  # "hanya menonton": masukan dari ponsel diabaikan
        if t == "ack":
            self.ack.set()
        elif t == "move":                      # trackpad: gerak relatif
            mouse.move(int(clamp(m["dx"], -2000, 2000)), int(clamp(m["dy"], -2000, 2000)))
        elif t == "pos" and self.mon:          # sentuh langsung: 0..1 di layar aktif
            x, y = clamp(m["x"], 0, 1), clamp(m["y"], 0, 1)
            mouse.position = (self.mon["left"] + int(x * (self.mon["width"] - 1)),
                              self.mon["top"] + int(y * (self.mon["height"] - 1)))
        elif t == "click":
            mouse.click(BUTTONS[m.get("b", "left")], int(clamp(m.get("n", 1), 1, 3)))
        elif t == "down":
            b = m.get("b", "left")
            mouse.press(BUTTONS[b])
            self.held_buttons.add(b)
        elif t == "up":
            b = m.get("b", "left")
            mouse.release(BUTTONS[b])
            self.held_buttons.discard(b)
        elif t == "scroll":
            mouse.scroll(int(clamp(m.get("dx", 0), -20, 20)), int(clamp(m.get("dy", 0), -20, 20)))
        elif t == "text":
            keyboard.type(str(m["s"])[:5000])
        elif t == "key":
            self.tap(m["k"], [x for x in m.get("mods", []) if x in MODS])
        elif t == "video":
            self.monitor = int(m.get("monitor", self.monitor))
            self.width = int(clamp(m.get("width", self.width), 320, 3840))
            self.quality = int(clamp(m.get("quality", self.quality), 20, 90))

    def tap(self, name, mods):
        if name in KEYS:
            key = KEYS[name]
        elif len(name) == 1:
            key = KeyCode.from_char(name)
        else:
            return
        pressed = []
        try:
            for mod in mods:
                keyboard.press(KEYS[mod])
                pressed.append(KEYS[mod])
            keyboard.press(key)
            keyboard.release(key)
        finally:
            for k in reversed(pressed):
                keyboard.release(k)


async def send_frames(ws, s):
    loop = asyncio.get_running_loop()
    last_hash, last_cursor, failed = None, None, None
    try:
        while not ws.closed:
            started = time.monotonic()
            # Tunggu ponsel selesai menggambar agar antrean tidak menumpuk.
            try:
                await asyncio.wait_for(s.ack.wait(), 3)
            except asyncio.TimeoutError:
                pass
            try:
                mon, jpeg, last_hash = await loop.run_in_executor(
                    capture_thread, grab, s.monitor, s.width, s.quality, last_hash)
            except Exception as e:  # layar mati atau izin belum ada: tetap tersambung, coba lagi
                if failed != str(e):
                    failed = str(e)
                    print("Gagal menangkap layar:", e, file=sys.stderr)
                    await ws.send_json({"t": "error", "s": failed if isinstance(e, NoScreen)
                                        else "Layar tidak bisa ditangkap. Cek izin di komputer."})
                await loop.run_in_executor(capture_thread, forget_screens)
                await asyncio.sleep(1)
                continue
            failed = None
            s.mon = mon
            x, y = mouse.position
            cursor = ((x - mon["left"]) / mon["width"], (y - mon["top"]) / mon["height"])
            if cursor != last_cursor:
                last_cursor = cursor
                await ws.send_json({"t": "cursor", "x": cursor[0], "y": cursor[1]})
            if jpeg:
                s.ack.clear()
                await ws.send_bytes(jpeg)
            await asyncio.sleep(max(0.01, 1 / 20 - (time.monotonic() - started)))
    except (ConnectionError, asyncio.CancelledError):
        pass
    except Exception as e:
        print("Pengiriman layar berhenti:", e, file=sys.stderr)
        if not ws.closed:
            await ws.close()


def new_file(folder, filename):
    """Jalur baru yang aman di dalam folder unduhan."""
    name = re.sub(r'[\x00-\x1f<>:"/\\|?*]', "_", filename).lstrip(". ")[-150:] or "berkas"
    folder.mkdir(parents=True, exist_ok=True)
    target, i = folder / name, 1
    while target.exists():
        target = folder / f"{Path(name).stem} ({i}){Path(name).suffix}"
        i += 1
    return target


class Upload:
    def __init__(self, folder, filename):
        self.path, self.size = new_file(folder, filename), 0
        self.file = open(self.path, "xb")

    def write(self, data):
        self.size += len(data)
        if self.size > MAX_UPLOAD:
            raise ValueError("berkas terlalu besar")
        self.file.write(data)

    def abort(self):
        self.file.close()
        self.path.unlink(missing_ok=True)


def permissions():
    """Izin macOS yang dibutuhkan; di sistem lain dianggap ada."""
    if sys.platform != "darwin":
        return {"screen": True, "access": True}
    try:
        from ApplicationServices import AXIsProcessTrusted
        from Quartz import CGPreflightScreenCaptureAccess
        return {"screen": bool(CGPreflightScreenCaptureAccess()), "access": bool(AXIsProcessTrusted())}
    except Exception:
        return {"screen": True, "access": True}


def shortcut_folders():
    if sys.platform == "win32":
        return [Path(os.environ.get(v, "")) / "Microsoft/Windows/Start Menu/Programs" for v in ("APPDATA", "PROGRAMDATA")]
    return [Path.home() / ".local/share/applications", Path("/usr/share/applications"),
            Path("/var/lib/snapd/desktop/applications"), Path("/var/lib/flatpak/exports/share/applications")]


def find_shortcut(name):
    """Pintasan menu Start (Windows) atau berkas .desktop (Linux) yang namanya cocok."""
    want, suffix = name.casefold(), ".lnk" if sys.platform == "win32" else ".desktop"
    found = [p for d in shortcut_folders() if d.is_dir() for p in d.rglob("*" + suffix)]
    stem = lambda p: p.stem.casefold().rsplit(".", 1)[-1] if suffix == ".desktop" else p.stem.casefold()
    return next((p for p in found if stem(p) == want or p.stem.casefold() == want), None) \
        or next((p for p in sorted(found) if want in p.stem.casefold()), None)


def open_app(name):
    """Buka cepat: hanya nama aplikasi (bukan jalur, alamat, atau perintah)."""
    if not re.fullmatch(r"[\w][\w .+&()-]{0,60}", name):
        return "Nama aplikasi tidak sah"
    missing = f"Aplikasi {name} tidak ditemukan"
    if sys.platform == "darwin":
        done = subprocess.run(["open", "-a", name], capture_output=True, timeout=10)
        return f"Membuka {name}" if done.returncode == 0 else missing
    shortcut = find_shortcut(name)
    if not shortcut:
        return missing
    if sys.platform == "win32":
        os.startfile(shortcut)
    else:
        subprocess.Popen(["gio", "launch", str(shortcut)], stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    return f"Membuka {name}"


def lock_screen():
    """Kunci layar komputer (butuh kata sandi untuk membukanya lagi)."""
    if sys.platform == "win32":
        import ctypes
        ctypes.windll.user32.LockWorkStation()
    elif sys.platform == "darwin":  # Ctrl+Cmd+Q: Kunci Layar
        Session().tap("q", ["ctrl", "cmd"])
    else:
        subprocess.run(["loginctl", "lock-session"], check=True, capture_output=True, timeout=10)


async def watch_clipboard(ws):
    """Kirim isi papan klip komputer setiap kali berubah (diminta ponsel)."""
    loop = asyncio.get_running_loop()
    last = None
    try:
        while not ws.closed:
            if settings.get("clipboard"):
                now = await loop.run_in_executor(None, pyperclip.paste)
                if last is not None and now != last:
                    await ws.send_json({"t": "clip", "s": now[:20000], "auto": True})
                last = now
            await asyncio.sleep(1.5)
    except (ConnectionError, pyperclip.PyperclipException, asyncio.CancelledError):
        pass


class App:
    def __init__(self, token, download_dir, relay=None):
        self.token, self.download_dir = token, download_dir
        self.failures = {}
        self.active, self.lock_timer = 0, None
        self.relay = relay  # (alamat, kunci) server penghubung, bila dipakai

    def check(self, request, candidate):
        """Cocokkan token; blokir 1 menit setelah 5 kali gagal."""
        ip, now = request.remote, time.monotonic()
        if ip in ("127.0.0.1", "::1"):  # lewat terowongan: pakai alamat pengunjung aslinya
            ip = request.headers.get("CF-Connecting-IP", ip)
        recent = [t for t in self.failures.get(ip, []) if now - t < 60]
        ok = len(recent) < 5 and hmac.compare_digest(str(candidate).encode(), self.token.encode())
        if not ok:
            recent.append(now)
        self.failures[ip] = recent[-5:]
        return ok

    async def websocket(self, request):
        origin = request.headers.get("Origin")
        if origin and urlsplit(origin).netloc != request.headers.get("Host"):
            raise web.HTTPForbidden()
        ws = web.WebSocketResponse(heartbeat=20, max_msg_size=64 * 1024)
        await ws.prepare(request)
        try:
            hello = await ws.receive_json(timeout=10)
            authorized = self.check(request, hello.get("token", ""))
        except Exception:
            authorized = False
        if not authorized:
            await ws.close(code=4001, message=b"token salah")
            return ws

        await self.session(ws, request.remote)
        return ws

    def lock_now(self):
        self.lock_timer = None
        try:
            lock_screen()
        except Exception as e:
            print("Gagal mengunci layar:", e, file=sys.stderr)

    def folder(self):
        chosen = settings.get("save_dir")
        return Path(chosen) if chosen else self.download_dir

    async def session(self, ws, who):
        """Layani satu ponsel yang sudah terbukti sah, lewat jalur apa pun."""
        s, loop = Session(), asyncio.get_running_loop()
        mons = await loop.run_in_executor(capture_thread, monitors)
        await ws.send_json({"t": "hello", "monitors": len(mons), "os": sys.platform,
                            "name": socket.gethostname()})
        print("Tersambung:", who)
        sender = asyncio.create_task(send_frames(ws, s))
        clipboard, lock_on_leave = None, False
        self.active += 1
        if self.lock_timer:
            self.lock_timer.cancel()
            self.lock_timer = None
        try:
            async for msg in ws:
                if msg.type != WSMsgType.TEXT:
                    continue
                try:
                    m = json.loads(msg.data)
                    if m.get("t") == "ping":
                        await ws.send_json({"t": "pong", "at": m.get("at"), "input": settings.get("allow_input"),
                                            **permissions()})
                    elif m.get("t") == "open" and settings.get("allow_input"):
                        note = await loop.run_in_executor(None, open_app, str(m.get("name", "")))
                        await ws.send_json({"t": "info", "s": note})
                    elif m.get("t") == "lock" and settings.get("allow_input"):
                        await loop.run_in_executor(None, lock_screen)
                        await ws.send_json({"t": "info", "s": "Komputer dikunci"})
                    elif m.get("t") == "lock_on_leave":
                        lock_on_leave = bool(m.get("on"))
                    elif m.get("t") == "clip_watch":
                        if clipboard:
                            clipboard.cancel()
                        clipboard = asyncio.create_task(watch_clipboard(ws)) if m.get("on") else None
                    elif m.get("t") in ("clip_get", "clip_set") and not settings.get("clipboard"):
                        await ws.send_json({"t": "info", "s": "Papan klip dimatikan di komputer"})
                    elif m.get("t") == "file_begin" and not settings.get("receive_files"):
                        await ws.send_json({"t": "info", "s": "Komputer tidak menerima berkas"})
                    elif m.get("t") == "file_begin":
                        if s.upload:
                            s.upload.abort()
                        s.upload = Upload(self.folder(), str(m["name"]))
                    elif m.get("t") == "file_data" and s.upload:
                        s.upload.write(base64.b64decode(m["b"]))
                    elif m.get("t") == "file_end" and s.upload:
                        s.upload.file.close()
                        await ws.send_json({"t": "info", "s": "Tersimpan di komputer: " + s.upload.path.name})
                        s.upload = None
                    elif m.get("t") == "clip_get":
                        await ws.send_json({"t": "clip", "s": pyperclip.paste()[:20000]})
                    elif m.get("t") == "clip_set":
                        pyperclip.copy(str(m["s"]))
                        await ws.send_json({"t": "info", "s": "Disalin ke komputer"})
                    else:
                        s.handle(m)
                except Exception as e:
                    print("Perintah gagal:", e, file=sys.stderr)
                    await ws.send_json({"t": "info", "s": "Perintah gagal di komputer"})
        finally:
            self.active -= 1
            if lock_on_leave and not self.active and settings.get("allow_input"):
                self.lock_timer = loop.call_later(LOCK_DELAY, self.lock_now)  # batal bila ponsel kembali
            sender.cancel()
            if clipboard:
                clipboard.cancel()
            s.release()
            if s.upload:
                s.upload.abort()
            print("Terputus:", who)

    async def upload(self, request):
        if not self.check(request, request.headers.get("X-Token", "")):
            raise web.HTTPUnauthorized()
        if not settings.get("receive_files"):
            raise web.HTTPForbidden()
        field = await (await request.multipart()).next()
        if field is None or not field.filename:
            raise web.HTTPBadRequest()
        target = new_file(self.folder(), field.filename)
        size = 0
        try:
            with open(target, "xb") as f:
                while chunk := await field.read_chunk(256 * 1024):
                    size += len(chunk)
                    if size > MAX_UPLOAD:
                        raise web.HTTPRequestEntityTooLarge(max_size=MAX_UPLOAD, actual_size=size)
                    f.write(chunk)
        except BaseException:
            target.unlink(missing_ok=True)
            raise
        return web.json_response({"name": target.name})

    def web_app(self):
        app = web.Application()

        async def index(_):
            return web.FileResponse(HERE / "web" / "index.html", headers={"Cache-Control": "no-cache"})

        async def font(_):
            return web.FileResponse(HERE / "web" / "font.woff2")

        async def icon(_):
            return web.FileResponse(HERE / "web" / "icon.png")

        if self.relay:
            async def start(app):
                address, key = self.relay

                async def phone(channel):
                    # Pesan pertama harus bisa dibuka: bukti ponsel memegang kuncinya.
                    try:
                        first = await asyncio.wait_for(anext(channel), 15)
                    except (StopAsyncIteration, asyncio.TimeoutError):
                        return
                    if json.loads(first.data).get("t") == "ready":
                        await self.session(channel, "lewat server penghubung")

                app["relay"] = asyncio.create_task(secure.serve(address, key, phone))
                app["account"] = asyncio.create_task(account.watch(address, key))

            app.on_startup.append(start)

        app.router.add_get("/", index)
        app.router.add_get("/ws", self.websocket)
        app.router.add_post("/upload", self.upload)
        app.router.add_get("/icon.png", icon)
        app.router.add_get("/font.woff2", font)
        return app


def lan_ip():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))  # tidak mengirim apa pun; hanya memilih antarmuka
            return s.getsockname()[0]
        except OSError:
            return "127.0.0.1"


def tailscale_ip():
    """Alamat Tailscale komputer ini, atau None bila Tailscale tidak aktif."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("100.100.100.100", 53))  # tidak mengirim apa pun; hanya memilih antarmuka
            ip = s.getsockname()[0]
        except OSError:
            return None
    # Rentang Tailscale 100.64.0.0/10, dan bukan lewat jalur internet biasa.
    inside = ipaddress.ip_address(ip) in ipaddress.ip_network("100.64.0.0/10")
    return ip if inside and ip != lan_ip() else None


def relay_setting(reset=False):
    """(alamat, kunci) bila server penghubung sudah diatur, selain itu None."""
    url = secure.relay_url()
    return (url, secure.load_key(reset)) if url else None


def show(url):
    print(f"\n  {url}\n")
    try:
        import qrcode
        q = qrcode.QRCode(border=1)
        q.add_data(url)
        q.print_ascii(invert=True)
    except (ImportError, UnicodeError):  # konsol Windows lama tidak bisa menggambar QR
        pass
    sys.stdout.flush()


def announce(tunnel, token):
    atexit.register(tunnel.stop)
    while not tunnel.url and not tunnel.failed:
        time.sleep(0.5)
    if tunnel.failed:
        print("Alamat internet gagal dibuat. Pastikan cloudflared terpasang.", file=sys.stderr)
    else:
        print("Alamat untuk dari mana saja (lewat internet):")
        show(f"{tunnel.url}/#{token}")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--host", default="0.0.0.0")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--reset-token", action="store_true", help="buat token baru (ponsel lama diputus)")
    p.add_argument("--internet", action="store_true", help="bisa diakses dari mana saja (perlu cloudflared)")
    p.add_argument("--relay", help="alamat server penghubung RemoLife, mis. https://remolife.contoh.id")
    p.add_argument("--login", action="store_true", help="masuk dengan email (perlu server penghubung)")
    a = p.parse_args()
    if a.relay:
        os.environ["REMOLIFE_RELAY"] = a.relay
    relay = relay_setting(a.reset_token)
    if a.login:
        if not relay:
            sys.exit("Atur dulu server penghubung: --relay https://…")
        print(asyncio.run(account.login(relay[0], lambda q: input(q + " ").strip())))
        return
    token = load_token(a.reset_token)
    host = lan_ip() if a.host == "0.0.0.0" else a.host
    url = f"http://{host}:{a.port}/#{token}"
    print("\nRemoLife siap. Alamat di jaringan yang sama:")
    show(url)
    tailnet = tailscale_ip()
    if relay:
        print("Alamat lewat server RemoLife (dari mana saja):")
        show(secure.address(*relay))
    elif tailnet and a.host == "0.0.0.0":
        print("Alamat Tailscale (dari mana saja):")
        show(f"http://{tailnet}:{a.port}/#{token}")
    elif a.internet:
        threading.Thread(target=announce, args=(Tunnel(a.port), token), daemon=True).start()
    print("Siapa pun yang punya alamat ini bisa mengendalikan komputer. Jangan dibagikan.\n", flush=True)
    web.run_app(App(token, Path.home() / "Downloads" / "RemoLife", relay).web_app(),
                host=a.host, port=a.port, print=None, access_log=None)


if __name__ == "__main__":
    main()
