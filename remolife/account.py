"""Sisi komputer: masuk dengan email dan menyetujui ponsel baru."""
import asyncio, base64, hashlib, json, os, secrets, shutil, socket, subprocess, sys
from pathlib import Path

import aiohttp
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

import secure

FILE = Path.home() / ".remolife-account"
ui_approve = None  # diisi aplikasi berjendela: fungsi(label, kode) -> bool


def b64(data):
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def unb64(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def session_token():
    return FILE.read_text().strip() if FILE.exists() else None


async def login(relay, ask):
    """ask(pertanyaan) -> jawaban atau None. Mengembalikan pesan hasil."""
    email = ask("Email Anda:")
    if not email:
        return "Dibatalkan."
    async with aiohttp.ClientSession(trust_env=True) as http:
        async with http.post(relay + "/auth/request", json={"email": email}) as r:
            if r.status != 200:
                return await r.text()
        code = ask(f"Kode 6 angka yang dikirim ke {email}:")
        if not code:
            return "Dibatalkan."
        async with http.post(relay + "/auth/verify", json={"email": email, "code": code}) as r:
            if r.status != 200:
                return await r.text()
            token = (await r.json())["token"]
    fd = os.open(FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(token)
    return "Berhasil masuk. Komputer ini akan muncul di ponsel yang memakai email yang sama."


def approve(label, code):
    """Tanya pemilik komputer. Jawaban bawaan selalu Tolak."""
    text = f'Izinkan "{label}" mengendalikan komputer ini?\n\nKode harus sama dengan di ponsel: {code}'
    if ui_approve:
        return ui_approve(label, code)
    if sys.platform == "darwin":
        script = ('on run argv\nset r to display dialog (item 1 of argv) with title "RemoLife" '
                  'buttons {"Tolak", "Izinkan"} default button "Tolak" giving up after 90\n'
                  'return button returned of r\nend run')
        out = subprocess.run(["osascript", "-e", script, text], capture_output=True, text=True)
        return out.stdout.strip() == "Izinkan"
    if sys.platform == "win32":
        import ctypes
        return ctypes.windll.user32.MessageBoxW(0, text, "RemoLife", 0x4 | 0x30 | 0x100 | 0x40000) == 6
    if sys.stdin and sys.stdin.isatty():
        return input(text + "\nKetik 'izinkan' untuk setuju: ").strip().lower() == "izinkan"
    if shutil.which("zenity"):
        return subprocess.run(["zenity", "--question", "--default-cancel", "--no-markup", "--text", text]).returncode == 0
    return False


def pair_code(phone, host):
    number = int.from_bytes(hashlib.sha256(b"remolife code" + phone + host).digest()[:4], "big")
    return f"{number % 10**6:06d}"


async def handle(http, relay, pid, key):
    url = f"{relay}/pair/{pid}"

    async def get():
        async with http.get(url) as r:
            r.raise_for_status()
            return await r.json()

    async def put(data):
        async with http.post(url, json=data) as r:
            r.raise_for_status()

    async def wait(field):
        for _ in range(60):
            data = await get()
            if field in data:
                return data
            await asyncio.sleep(1)
        raise asyncio.TimeoutError

    data = await get()
    if "host" in data:
        return
    mine = ec.generate_private_key(ec.SECP256R1())
    mine_public = mine.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    await put({"host": b64(mine_public)})
    data = await wait("nonce")
    phone = unb64(data["phone"])
    # Ponsel sudah berkomitmen sebelum melihat kunci kita; server tidak bisa menukar tanpa ketahuan.
    if hashlib.sha256(phone + unb64(data["nonce"])).hexdigest() != data["commit"]:
        print("Penautan ditolak: komitmen tidak cocok.", file=sys.stderr)
        return await put({"denied": "1"})
    label = "".join(c for c in data["label"] if c.isprintable())[:80]
    if not await asyncio.to_thread(approve, label, pair_code(phone, mine_public)):
        return await put({"denied": "1"})
    shared = mine.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), phone))
    wrap = HKDF(algorithm=hashes.SHA256(), length=32, salt=b"", info=b"remolife pair").derive(shared)
    iv = secrets.token_bytes(12)
    await put({"box": b64(iv + AESGCM(wrap).encrypt(iv, key.encode(), None))})


async def watch(relay, key):
    """Daftarkan komputer ke akun, lalu layani permintaan penautan."""
    registered = None
    while True:
        token = session_token()
        if token:
            try:
                headers = {"Authorization": "Bearer " + token}
                async with aiohttp.ClientSession(trust_env=True, headers=headers) as http:
                    device = secure.room_of(key)
                    if registered != token:
                        async with http.post(relay + "/devices", json={"id": device, "name": socket.gethostname()}) as r:
                            if r.status == 200:
                                registered = token
                    async with http.get(relay + "/pair", params={"device": device}) as r:
                        if r.status == 401:
                            registered = None
                        pending = await r.json() if r.status == 200 else []
                    for pid in pending:
                        await handle(http, relay, pid, key)
            except (aiohttp.ClientError, OSError, ValueError, KeyError, asyncio.TimeoutError) as e:
                print("Akun:", type(e).__name__, e, file=sys.stderr)
        await asyncio.sleep(3)
