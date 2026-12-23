"""Uji sungguhan lewat internet: server -> Cloudflare Tunnel -> klien (perlu layar)."""
import asyncio, socket, subprocess, sys

import aiohttp
import aiohttp.abc

import server
import tunnel

token = server.load_token()
app = subprocess.Popen([sys.executable, "server.py", "--host", "127.0.0.1"], stdout=subprocess.DEVNULL)
link = tunnel.Tunnel(8765)


class Doh(aiohttp.abc.AbstractResolver):
    """Tanya DNS publik lewat HTTPS, agar tidak bergantung pada DNS mesin penguji."""

    async def resolve(self, host, port=0, family=socket.AF_INET):
        async with aiohttp.ClientSession() as s:
            async with s.get("https://cloudflare-dns.com/dns-query", params={"name": host, "type": "A"},
                             headers={"accept": "application/dns-json"}) as r:
                data = await r.json(content_type=None)
        ips = [a["data"] for a in data.get("Answer", []) if a["type"] == 1]
        if not ips:
            raise OSError(f"DNS publik belum mengenal nama ini (status {data.get('Status')})")
        print("DNS publik:", ips[0], flush=True)
        return [{"hostname": host, "host": ip, "port": port, "family": socket.AF_INET,
                 "proto": 0, "flags": 0} for ip in ips]

    async def close(self):
        pass


async def check():
    for _ in range(150):
        if link.url or link.failed:
            break
        await asyncio.sleep(1)
    assert link.url, "terowongan gagal dibuat"
    print("Alamat:", link.url, flush=True)
    await asyncio.sleep(10)
    last = None
    for _ in range(20):
        try:
            async with aiohttp.ClientSession(connector=aiohttp.TCPConnector(resolver=Doh())) as s:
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
