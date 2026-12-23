"""Alamat internet sementara lewat Cloudflare Quick Tunnel (tanpa akun)."""
import json, re, secrets, shutil, socket, ssl, struct, subprocess, sys, threading, time, urllib.request
from pathlib import Path

import certifi

HERE = Path(__file__).resolve().parent
ADDRESS = re.compile(r"https://[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com")


def find():
    name = "cloudflared.exe" if sys.platform == "win32" else "cloudflared"
    bundled = HERE / "bin" / name
    return str(bundled) if bundled.exists() else shutil.which("cloudflared")


def ask(nameserver, name):
    """True bila server DNS asal sudah punya alamat (A) untuk nama ini."""
    qname = b"".join(bytes([len(part)]) + part.encode() for part in name.split(".")) + b"\0"
    ident = secrets.token_bytes(2)
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.settimeout(5)
        s.sendto(ident + struct.pack(">HHHHH", 0, 1, 0, 0, 0) + qname + struct.pack(">HH", 1, 1), (nameserver, 53))
        reply = s.recv(512)
    return reply[:2] == ident and reply[3] & 15 == 0 and reply[6:8] != b"\0\0"


def wait_for_dns(url, limit=90):
    """Tunggu sampai nama baru itu terdaftar. Bertanya lewat DNS biasa terlalu
    dini membuat jawaban "tidak ada" tersimpan lama, jadi yang ditanya server asalnya."""
    name = url.split("//")[1]
    try:
        context = ssl.create_default_context(cafile=certifi.where())
        request = urllib.request.Request("https://cloudflare-dns.com/dns-query?type=NS&name=trycloudflare.com",
                                         headers={"accept": "application/dns-json"})
        with urllib.request.urlopen(request, timeout=10, context=context) as response:
            host = json.load(response)["Answer"][0]["data"].rstrip(".")
        nameserver = socket.gethostbyname(host)
        end = time.monotonic() + limit
        while time.monotonic() < end:
            if ask(nameserver, name):
                time.sleep(5)
                return
            time.sleep(3)
    except (OSError, ValueError, KeyError) as e:
        print("Tidak bisa memeriksa DNS:", e, file=sys.stderr)
        time.sleep(45)


class Tunnel:
    """url terisi setelah terowongan tersambung; failed bila tidak bisa dibuat."""

    def __init__(self, port):
        self.url, self.failed, self.process = None, False, None
        exe = find()
        if not exe:
            self.failed = True
            return
        try:
            self.process = subprocess.Popen(
                [exe, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{port}"],
                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except OSError as e:
            print("cloudflared gagal dijalankan:", e, file=sys.stderr)
            self.failed = True
            return
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        found = None
        for raw in self.process.stderr:  # terus dibaca agar pipa tidak penuh
            line = raw.decode("utf-8", "replace")
            match = ADDRESS.search(line)
            if match:
                found = match.group(0)
            if found and "Registered tunnel connection" in line:
                wait_for_dns(found)
                self.url = found
        self.url, self.failed = None, True

    def stop(self):
        if self.process and self.process.poll() is None:
            self.process.terminate()
