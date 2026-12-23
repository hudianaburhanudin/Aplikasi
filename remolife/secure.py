"""Sambungan lewat server penghubung RemoLife, terenkripsi ujung ke ujung.

Kunci 32 byte hanya ada di komputer dan di ponsel (lewat QR). Server penghubung
hanya meneruskan data acak: ia tidak bisa membaca layar maupun ketikan.
"""
import asyncio, base64, json, os, secrets, sys
from pathlib import Path

import aiohttp
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

KEY_FILE = Path.home() / ".remolife-key"
RELAY_FILE = Path.home() / ".remolife-relay"


def relay_url():
    """Alamat server penghubung, mis. https://remolife.contoh.id (atau None)."""
    url = os.environ.get("REMOLIFE_RELAY") or (RELAY_FILE.read_text().strip() if RELAY_FILE.exists() else "")
    return url.rstrip("/") or None


def load_key(reset=False):
    if not reset and KEY_FILE.exists():
        key = KEY_FILE.read_text().strip()
        if len(key) == 43:
            return key
    key = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode().rstrip("=")
    fd = os.open(KEY_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(key)
    return key


def address(relay, key):
    return f"{relay}/#k={key}"  # bagian setelah # tidak pernah dikirim ke server


def derive(key, info, salt=b"", length=32):
    raw = base64.urlsafe_b64decode(key + "=")
    return HKDF(algorithm=hashes.SHA256(), length=length, salt=salt, info=info).derive(raw)


def room_of(key):
    return derive(key, b"remolife room", length=16).hex()


class Message:
    type = aiohttp.WSMsgType.TEXT

    def __init__(self, data):
        self.data = data


class Channel:
    """Satu ponsel; bentuknya sama dengan WebSocket yang dipakai server lokal."""

    def __init__(self, ws, key, nonce_phone, nonce_host):
        salt = nonce_phone + nonce_host
        self.ws, self.closed = ws, False
        self.sealer = AESGCM(derive(key, b"remolife h2c", salt))
        self.opener = AESGCM(derive(key, b"remolife c2h", salt))
        self.sent = self.received = 0
        self.lock, self.queue = asyncio.Lock(), asyncio.Queue(maxsize=256)

    async def _send(self, data):
        async with self.lock:  # urutan nomor harus sama dengan urutan kirim
            nonce = self.sent.to_bytes(12, "big")
            self.sent += 1
            await self.ws.send_bytes(self.sealer.encrypt(nonce, data, None))

    async def send_json(self, obj):
        await self._send(b"\x00" + json.dumps(obj).encode())

    async def send_bytes(self, jpeg):
        await self._send(b"\x01" + jpeg)

    def open(self, data):
        """Buka satu pesan; gagal bila palsu, diulang, atau tidak berurutan."""
        plain = self.opener.decrypt(self.received.to_bytes(12, "big"), data, None)
        self.received += 1
        return plain[1:].decode()

    async def close(self):
        if not self.closed:
            self.closed = True
            while not self.queue.empty():
                self.queue.get_nowait()
            self.queue.put_nowait(None)

    def __aiter__(self):
        return self

    async def __anext__(self):
        data = await self.queue.get()
        if data is None:
            raise StopAsyncIteration
        try:
            return Message(self.open(data))
        except Exception:
            await self.close()
            raise StopAsyncIteration


async def serve(relay, key, session):
    """Tunggu ponsel di server penghubung; sambung ulang bila terputus."""
    url = f"{relay}/r?role=host&room={room_of(key)}"
    while True:
        channel, task = None, None

        async def end():
            nonlocal channel, task
            if channel:
                await channel.close()
            if task:
                await asyncio.gather(task, return_exceptions=True)
            channel, task = None, None

        try:
            async with aiohttp.ClientSession(trust_env=True) as http:
                async with http.ws_connect(url, heartbeat=20, max_msg_size=256 * 1024) as ws:
                    print("Terhubung ke server penghubung.", flush=True)
                    async for msg in ws:
                        if msg.type == aiohttp.WSMsgType.TEXT:  # pesan dari server: ponsel keluar
                            await end()
                        elif msg.type == aiohttp.WSMsgType.BINARY:
                            data = msg.data
                            if len(data) == 17 and data[:1] == b"H":  # salam dari ponsel baru
                                await end()
                                nonce = secrets.token_bytes(16)
                                channel = Channel(ws, key, data[1:], nonce)
                                await ws.send_bytes(b"H" + nonce)
                                task = asyncio.create_task(session(channel))
                            elif channel and not channel.closed:
                                if channel.queue.full():
                                    await channel.close()
                                else:
                                    channel.queue.put_nowait(data)
        except (aiohttp.ClientError, OSError, asyncio.TimeoutError) as e:
            print("Server penghubung tidak terjangkau:", e, file=sys.stderr)
        finally:
            await end()
        await asyncio.sleep(3)
