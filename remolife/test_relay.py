"""Uji server penghubung: komputer -> relay -> ponsel, terenkripsi (perlu layar)."""
import asyncio, base64, json, os, secrets, tempfile
from pathlib import Path

home = tempfile.mkdtemp()
os.environ["HOME"] = os.environ["USERPROFILE"] = home

import aiohttp
from aiohttp import web
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

import secure, server
from relay.relay import create_app


async def start(app):
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "127.0.0.1", 0)
    await site.start()
    return runner, site._server.sockets[0].getsockname()[1]


async def phone(http, url, key):
    ws = await http.ws_connect(f"{url}/r?role=client&room={secure.room_of(key)}")
    mine = secrets.token_bytes(16)
    await ws.send_bytes(b"H" + mine)
    reply = await ws.receive(timeout=5)
    salt = mine + reply.data[1:]
    seal = AESGCM(secure.derive(key, b"remolife c2h", salt))
    opener = AESGCM(secure.derive(key, b"remolife h2c", salt))
    return ws, seal, opener


async def main():
    # host selalu mencoba menyambung; tugasnya dibatalkan saat pengujian selesai
    seen = []
    relay, port = await start(create_app())
    url = f"http://127.0.0.1:{port}"
    key = secure.load_key()
    host, _ = await start(server.App("x" * 24, Path(home) / "unduhan", (url, key)).web_app())
    await asyncio.sleep(1)
    async with aiohttp.ClientSession() as http:
        ws, seal, opener = await phone(http, url, key)
        sent = 0

        async def send(obj):
            nonlocal sent
            await ws.send_bytes(seal.encrypt(sent.to_bytes(12, "big"), b"\0" + json.dumps(obj).encode(), None))
            sent += 1

        await send({"t": "ready"})
        await send({"t": "file_begin", "name": "../rahasia.txt"})
        await send({"t": "file_data", "b": base64.b64encode(b"isi").decode()})
        await send({"t": "file_end"})
        got = 0
        while not (any(k == "screen" for k in seen) and any("Tersimpan" in k for k in seen)):
            msg = await ws.receive(timeout=10)
            assert msg.type == aiohttp.WSMsgType.BINARY, msg
            assert b"hello" not in msg.data and msg.data[:3] != b"\x01\xff\xd8", "data terbaca oleh relay"
            plain = opener.decrypt(got.to_bytes(12, "big"), msg.data, None)
            got += 1
            seen.append("screen" if plain[0] == 1 else plain[1:].decode())
        assert (Path(home) / "unduhan" / "_rahasia.txt").read_bytes() == b"isi"
        print("OK: layar dan berkas lewat server penghubung, terenkripsi")

        # Pesan palsu/ulangan harus memutus sesi, bukan dijalankan.
        await ws.send_bytes(secrets.token_bytes(40))
        await asyncio.sleep(1)
        await ws.close()

        # Ponsel dengan kunci salah berada di ruang lain: tidak menemukan komputer.
        other = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode().rstrip("=")
        bad = await http.ws_connect(f"{url}/r?role=client&room={secure.room_of(other)}")
        msg = await bad.receive(timeout=5)
        assert bad.close_code == 4004, (msg, bad.close_code)
        print("OK: kunci salah ditolak")
    await host.cleanup()
    await relay.cleanup()


asyncio.run(main())
