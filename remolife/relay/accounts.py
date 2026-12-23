"""Akun email, daftar komputer, dan perantara penautan.

Server hanya menyimpan email, sesi (tersandi satu arah), dan nama komputer.
Kunci enkripsi layar tidak pernah ada di sini: ia dikirim komputer ke ponsel
dalam keadaan terenkripsi saat penautan.
"""
import asyncio, hashlib, hmac, os, re, secrets, smtplib, sqlite3, ssl, time
from email.message import EmailMessage

from aiohttp import web

CODE_TTL, PAIR_TTL, SESSION_TTL = 600, 180, 180 * 86400
STORE = web.AppKey("store", object)


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def send_mail(to, code):
    """Kirim lewat SMTP. REMOLIFE_DEV_CODES (berkas) hanya untuk pengujian."""
    dev = os.environ.get("REMOLIFE_DEV_CODES")
    if dev:
        with open(dev, "a") as f:
            f.write(f"{to} {code}\n")
        return
    msg = EmailMessage()
    msg["From"], msg["To"] = os.environ["SMTP_FROM"], to
    msg["Subject"] = f"Kode masuk RemoLife: {code}"
    msg.set_content(f"Kode masuk RemoLife Anda: {code}\nBerlaku 10 menit. Abaikan bila bukan Anda.")
    with smtplib.SMTP(os.environ["SMTP_HOST"], int(os.environ.get("SMTP_PORT", "587")), timeout=20) as s:
        s.starttls(context=ssl.create_default_context())
        s.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        s.send_message(msg)


class Store:
    def __init__(self, path):
        self.db = sqlite3.connect(path)
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, email TEXT, expires REAL);
            CREATE TABLE IF NOT EXISTS devices(email TEXT, id TEXT, name TEXT, PRIMARY KEY(email, id));
        """)
        self.codes, self.pairs, self.hits = {}, {}, {}

    def limit(self, key, times, seconds):
        now = time.monotonic()
        recent = [t for t in self.hits.get(key, []) if now - t < seconds]
        if len(recent) >= times:
            raise web.HTTPTooManyRequests(text="Terlalu sering. Coba lagi nanti.")
        self.hits[key] = recent + [now]

    def run(self, sql, *args):
        with self.db:
            return self.db.execute(sql, args).fetchall()


def client_ip(request):
    # Di belakang Caddy, alamat asli ada di X-Forwarded-For (hanya bila TRUST_PROXY diisi).
    if os.environ.get("TRUST_PROXY"):
        return request.headers.get("X-Forwarded-For", request.remote).split(",")[-1].strip()
    return request.remote


async def body(request, *fields):
    try:
        data = await request.json()
        values = [data[f] for f in fields]
        assert all(isinstance(v, str) and len(v) <= 600 for v in values)
    except Exception:
        raise web.HTTPBadRequest()
    return values


def user(request):
    token = request.headers.get("Authorization", "").removeprefix("Bearer ")
    rows = request.app[STORE].run("SELECT email FROM sessions WHERE token=? AND expires>?", digest(token), time.time())
    if not rows:
        raise web.HTTPUnauthorized()
    return rows[0][0]


async def request_code(request):
    store = request.app[STORE]
    email = (await body(request, "email"))[0].strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise web.HTTPBadRequest(text="Email tidak sah")
    store.limit(("mail", email), 3, 600)
    store.limit(("mail-ip", client_ip(request)), 10, 600)
    code = f"{secrets.randbelow(10**6):06d}"
    store.codes[email] = [digest(code), time.monotonic() + CODE_TTL, 0]
    try:
        await asyncio.to_thread(send_mail, email, code)
    except (KeyError, OSError, smtplib.SMTPException) as e:
        print("Gagal mengirim email:", type(e).__name__, e)
        raise web.HTTPServiceUnavailable(text="Email tidak bisa dikirim")
    return web.json_response({})


async def verify(request):
    store = request.app[STORE]
    email, code = await body(request, "email", "code")
    email = email.strip().lower()
    entry = store.codes.get(email)
    if not entry or entry[1] < time.monotonic() or entry[2] >= 5:
        raise web.HTTPUnauthorized(text="Kode kedaluwarsa. Minta kode baru.")
    entry[2] += 1
    if not hmac.compare_digest(entry[0], digest(code.strip())):
        raise web.HTTPUnauthorized(text="Kode salah")
    del store.codes[email]
    token = secrets.token_urlsafe(32)
    store.run("INSERT INTO sessions VALUES(?,?,?)", digest(token), email, time.time() + SESSION_TTL)
    return web.json_response({"token": token})


async def devices(request):
    email, store = user(request), request.app[STORE]
    rooms = request.app["rooms_ref"]
    rows = store.run("SELECT id, name FROM devices WHERE email=?", email)
    return web.json_response([{"id": i, "name": n, "online": "host" in rooms.get(i, {})} for i, n in rows])


async def add_device(request):
    email = user(request)
    device, name = await body(request, "id", "name")
    if not re.fullmatch(r"[0-9a-f]{32}", device):
        raise web.HTTPBadRequest()
    store = request.app[STORE]
    if len(store.run("SELECT id FROM devices WHERE email=?", email)) >= 20:
        store.run("DELETE FROM devices WHERE email=?", email)
    store.run("INSERT OR REPLACE INTO devices VALUES(?,?,?)", email, device, name[:80])
    return web.json_response({})


async def delete_account(request):
    email, store = user(request), request.app[STORE]
    store.run("DELETE FROM devices WHERE email=?", email)
    store.run("DELETE FROM sessions WHERE email=?", email)
    store.pairs = {k: v for k, v in store.pairs.items() if v["email"] != email}
    return web.json_response({})


async def logout(request):
    user(request)
    token = request.headers["Authorization"].removeprefix("Bearer ")
    request.app[STORE].run("DELETE FROM sessions WHERE token=?", digest(token))
    return web.json_response({})


def pair_of(request):
    email, store = user(request), request.app[STORE]
    pair = store.pairs.get(request.match_info["pid"])
    if not pair or pair["email"] != email or pair["expires"] < time.monotonic():
        raise web.HTTPNotFound()
    return pair


async def start_pair(request):
    """Ponsel: kirim komitmen atas kunci publiknya."""
    email, store = user(request), request.app[STORE]
    device, commit, label = await body(request, "device", "commit", "label")
    if not store.run("SELECT 1 FROM devices WHERE email=? AND id=?", email, device):
        raise web.HTTPNotFound()
    store.limit(("pair", email), 10, 600)
    store.pairs = {k: v for k, v in store.pairs.items() if v["expires"] > time.monotonic()}
    pid = secrets.token_hex(16)
    store.pairs[pid] = {"email": email, "device": device, "expires": time.monotonic() + PAIR_TTL,
                        "data": {"commit": commit, "label": label[:80]}}
    return web.json_response({"pid": pid})


async def pending(request):
    """Komputer: permintaan penautan untuk dirinya."""
    email, store = user(request), request.app[STORE]
    device = request.query.get("device")
    return web.json_response([pid for pid, p in store.pairs.items()
                              if p["email"] == email and p["device"] == device and p["expires"] > time.monotonic()])


async def get_pair(request):
    return web.json_response(pair_of(request)["data"])


async def put_pair(request):
    """Tiap isian hanya boleh ditulis sekali, supaya tidak bisa diganti di tengah jalan."""
    data = pair_of(request)["data"]
    try:
        new = await request.json()
        assert set(new) <= {"host", "phone", "nonce", "box", "denied"}
        assert all(isinstance(v, str) and len(v) <= 600 and k not in data for k, v in new.items())
    except Exception:
        raise web.HTTPBadRequest()
    data.update(new)
    return web.json_response({})


def setup(app, rooms, database):
    app[STORE] = Store(database)
    app["rooms_ref"] = rooms
    app.router.add_post("/auth/request", request_code)
    app.router.add_post("/auth/verify", verify)
    app.router.add_post("/auth/logout", logout)
    app.router.add_delete("/account", delete_account)
    app.router.add_get("/devices", devices)
    app.router.add_post("/devices", add_device)
    app.router.add_post("/pair", start_pair)
    app.router.add_get("/pair", pending)
    app.router.add_get("/pair/{pid}", get_pair)
    app.router.add_post("/pair/{pid}", put_pair)
