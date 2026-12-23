"""Uji sungguhan lewat internet: server -> Cloudflare Tunnel -> klien (perlu layar)."""
import asyncio, os, subprocess, sys, time

import aiohttp

import server
import tunnel

token = server.load_token()
app = subprocess.Popen([sys.executable, "server.py", "--host", "127.0.0.1"], stdout=subprocess.DEVNULL)
link = tunnel.Tunnel(8765)


async def check():
    for _ in range(60):
        if link.url or link.failed:
            break
        await asyncio.sleep(1)
    assert link.url, "terowongan gagal dibuat"
    print("Alamat:", link.url, flush=True)
    await asyncio.sleep(20)
    last = None
    for _ in range(20):
        try:
            async with aiohttp.ClientSession() as s:
                async with s.ws_connect(link.url + "/ws", origin=link.url) as ws:
                    await ws.send_json({"token": token})
                    hello = await ws.receive_json(timeout=15)
                    assert hello["t"] == "hello"
                    for _ in range(5):
                        msg = await ws.receive(timeout=15)
                        if msg.type == aiohttp.WSMsgType.BINARY:
                            print("Layar diterima lewat internet:", len(msg.data), "byte")
                            return
        except Exception as e:
            last = e
            await asyncio.sleep(10)
    raise SystemExit(f"gagal lewat internet: {last!r}")


try:
    asyncio.run(check())
finally:
    link.stop()
    app.terminate()
