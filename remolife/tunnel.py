"""Alamat internet sementara lewat Cloudflare Quick Tunnel (tanpa akun)."""
import re, shutil, subprocess, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ADDRESS = re.compile(r"https://[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com")


def find():
    name = "cloudflared.exe" if sys.platform == "win32" else "cloudflared"
    bundled = HERE / "bin" / name
    return str(bundled) if bundled.exists() else shutil.which("cloudflared")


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
                # Nama domain baru perlu waktu tersebar. Bila dibuka terlalu cepat,
                # jawaban "tidak ada" bisa tersimpan lama di DNS.
                time.sleep(10)
                self.url = found
        self.url, self.failed = None, True

    def stop(self):
        if self.process and self.process.poll() is None:
            self.process.terminate()
