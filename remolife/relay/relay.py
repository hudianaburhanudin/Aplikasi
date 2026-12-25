#!/usr/bin/env python3
"""Server penghubung RemoLife: meneruskan data terenkripsi antara komputer dan ponsel."""
import argparse, asyncio, os, re
from pathlib import Path

from aiohttp import WSMsgType, web

try:
    import accounts
except ImportError:  # dijalankan sebagai paket relay.relay
    from relay import accounts

HERE = Path(__file__).resolve().parent
WEB = HERE / "web" if (HERE / "web").is_dir() else HERE.parent / "web"
MAX_ROOMS = 2000
ROOMS = web.AppKey("rooms", dict)


async def connect(request):
    role, room_id = request.query.get("role"), request.query.get("room", "")
    if role not in ("host", "client") or not re.fullmatch(r"[0-9a-f]{32}", room_id):
        raise web.HTTPBadRequest()
    rooms = request.app[ROOMS]
    if room_id not in rooms and len(rooms) >= MAX_ROOMS:
        raise web.HTTPServiceUnavailable()
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=4 * 1024 * 1024)
    await ws.prepare(request)
    room = rooms.get(room_id, {})
    if role == "client" and "host" not in room:
        await ws.close(code=4004, message=b"komputer belum tersambung")
        return ws
    room = rooms.setdefault(room_id, room)
    old, room[role] = room.get(role), ws
    if old:
        await old.close(code=4009, message=b"digantikan")
    other = "client" if role == "host" else "host"
    try:
        async for msg in ws:
            # Hanya data biner (terenkripsi) yang diteruskan; teks khusus untuk server.
            peer = room.get(other)
            if msg.type == WSMsgType.BINARY and room.get(role) is ws and peer:
                await peer.send_bytes(msg.data)
    except ConnectionError:
        pass
    finally:
        if room.get(role) is ws:
            del room[role]
            peer = room.get(other)
            if peer and not peer.closed:
                if role == "client":
                    await peer.send_str('{"relay":"leave"}')
                else:
                    await peer.close(code=4004, message=b"komputer terputus")
        if not room and rooms.get(room_id) is room:
            del rooms[room_id]
    return ws


def create_app(database=None):
    app = web.Application(client_max_size=16 * 1024)
    app[ROOMS] = {}

    async def index(_):
        return web.FileResponse(WEB / "index.html", headers={"Referrer-Policy": "no-referrer"})

    async def font(_):
        return web.FileResponse(WEB / "font.woff2")

    async def icon(_):
        return web.FileResponse(WEB / "icon.png")

    app.router.add_get("/", index)
    app.router.add_get("/icon.png", icon)
    app.router.add_get("/font.woff2", font)
    app.router.add_get("/r", connect)
    # Akun email aktif bila SMTP diatur (atau mode pengujian).
    enabled = bool(os.environ.get("SMTP_HOST") or os.environ.get("REMOLIFE_DEV_CODES"))
    if enabled:
        accounts.setup(app, app[ROOMS], database or os.environ.get("REMOLIFE_DB", "remolife.db"))

    async def config(_):
        return web.json_response({"accounts": enabled})

    app.router.add_get("/config", config)
    return app


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8080)
    a = p.parse_args()
    web.run_app(create_app(), host=a.host, port=a.port, access_log=None)
