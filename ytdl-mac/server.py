#!/usr/bin/env python3
"""YouTube Downloader - server lokal (hanya Python standar) yang membungkus yt-dlp + ffmpeg.

Jalankan:  python3 server.py [--open] [--port 8765]
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
DEFAULT_PORT = 8765
DEFAULT_OUT = str(Path.home() / "Downloads" / "YouTube Downloader")

# Aplikasi GUI di macOS tidak mewarisi PATH Homebrew.
os.environ["PATH"] = os.pathsep.join(
    [str(HERE / "bin"), "/opt/homebrew/bin", "/opt/homebrew/sbin", "/usr/local/bin", os.environ.get("PATH", "")]
)

# ---------------------------------------------------------------- format
# native=True -> dihasilkan langsung oleh yt-dlp (tanpa re-encode).
X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"]
VIDEO = {
    "mp4":   {"label": "MP4 (H.264)",        "ext": "mp4",  "native": True,  "note": "Paling kompatibel (QuickTime, iPhone)"},
    "mkv":   {"label": "MKV",                "ext": "mkv",  "native": True,  "note": "Tanpa re-encode, semua codec"},
    "webm":  {"label": "WebM (VP9/Opus)",    "ext": "webm", "native": True,  "note": "Tanpa re-encode"},
    "mov":   {"label": "MOV",                "ext": "mov",  "enc": "libx264",    "args": X264 + ["-c:a", "aac", "-b:a", "192k"]},
    "m4v":   {"label": "M4V",                "ext": "m4v",  "enc": "libx264",    "args": X264 + ["-c:a", "aac", "-b:a", "192k", "-f", "mp4"]},
    "mpeg2": {"label": "MPEG-2 (.mpg)",      "ext": "mpg",  "enc": "mpeg2video", "note": "MPEG-2 video + MP2 audio",
              "args": ["-c:v", "mpeg2video", "-q:v", "3", "-pix_fmt", "yuv420p", "-c:a", "mp2", "-b:a", "224k", "-ar", "48000", "-f", "mpeg"]},
    "mpeg1": {"label": "MPEG-1 (.mpg)",      "ext": "mpg",  "enc": "mpeg1video", "note": "MPEG-1 video + MP2 audio",
              "args": ["-c:v", "mpeg1video", "-q:v", "4", "-r", "30", "-pix_fmt", "yuv420p", "-c:a", "mp2", "-b:a", "192k", "-ar", "44100", "-f", "mpeg"]},
    "mpeg4": {"label": "MPEG-4 Part 2 (AVI)", "ext": "avi", "enc": "mpeg4",      "note": "DivX/Xvid style",
              "args": ["-c:v", "mpeg4", "-vtag", "xvid", "-q:v", "4", "-c:a", "libmp3lame", "-b:a", "192k"]},
    "avi":   {"label": "AVI (H.264)",        "ext": "avi",  "enc": "libx264",    "args": X264 + ["-c:a", "libmp3lame", "-b:a", "192k"]},
    "wmv":   {"label": "WMV",                "ext": "wmv",  "enc": "wmv2",       "args": ["-c:v", "wmv2", "-b:v", "3000k", "-c:a", "wmav2", "-b:a", "192k"]},
    "flv":   {"label": "FLV",                "ext": "flv",  "enc": "libx264",    "args": X264 + ["-c:a", "aac", "-b:a", "128k", "-ar", "44100"]},
    "3gp":   {"label": "3GP",                "ext": "3gp",  "enc": "mpeg4",      "args": ["-c:v", "mpeg4", "-q:v", "5", "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-f", "3gp"]},
    "ogv":   {"label": "OGV (Theora)",       "ext": "ogv",  "enc": "libtheora",  "args": ["-c:v", "libtheora", "-q:v", "7", "-c:a", "libvorbis", "-q:a", "5"]},
    "ts":    {"label": "MPEG-TS (.ts)",      "ext": "ts",   "enc": "libx264",    "args": X264 + ["-c:a", "aac", "-b:a", "192k", "-f", "mpegts"]},
    "gif":   {"label": "GIF animasi",        "ext": "gif",  "enc": "gif",        "note": "Maks. 480px, 12 fps",
              "args": ["-vf", "fps=12,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse", "-an"]},
}
AUDIO = {
    "mp3":  {"label": "MP3",          "ext": "mp3",  "enc": "libmp3lame", "args": ["-c:a", "libmp3lame"]},
    "m4a":  {"label": "M4A (AAC)",    "ext": "m4a",  "enc": "aac",        "args": ["-c:a", "aac"]},
    "aac":  {"label": "AAC (ADTS)",   "ext": "aac",  "enc": "aac",        "args": ["-c:a", "aac", "-f", "adts"]},
    "opus": {"label": "Opus",         "ext": "opus", "enc": "libopus",    "args": ["-c:a", "libopus"]},
    "ogg":  {"label": "OGG (Vorbis)", "ext": "ogg",  "enc": "libvorbis",  "args": ["-c:a", "libvorbis"]},
    "flac": {"label": "FLAC",         "ext": "flac", "enc": "flac",       "lossless": True, "args": ["-c:a", "flac"]},
    "wav":  {"label": "WAV",          "ext": "wav",  "enc": "pcm_s16le",  "lossless": True, "args": ["-c:a", "pcm_s16le"]},
    "aiff": {"label": "AIFF",         "ext": "aiff", "enc": "pcm_s16be",  "lossless": True, "args": ["-c:a", "pcm_s16be"]},
    "alac": {"label": "ALAC (Apple Lossless)", "ext": "m4a", "enc": "alac", "lossless": True, "args": ["-c:a", "alac"]},
    "wma":  {"label": "WMA",          "ext": "wma",  "enc": "wmav2",      "args": ["-c:a", "wmav2"]},
    "ac3":  {"label": "AC-3 (Dolby)", "ext": "ac3",  "enc": "ac3",        "args": ["-c:a", "ac3"]},
    "mp2":  {"label": "MP2",          "ext": "mp2",  "enc": "mp2",        "args": ["-c:a", "mp2"]},
}
VIDEO_QUALITIES = ["best", "2160", "1440", "1080", "720", "480", "360", "240", "144"]
AUDIO_QUALITIES = ["320", "256", "192", "128", "96"]


# ---------------------------------------------------------------- alat bantu
def ytdlp_cmd():
    p = shutil.which("yt-dlp")
    if p:
        return [p]
    try:
        import yt_dlp  # noqa: F401
        return [sys.executable, "-m", "yt_dlp"]
    except Exception:
        return None


def ffmpeg_encoders():
    ff = shutil.which("ffmpeg")
    if not ff:
        return None
    try:
        out = subprocess.run([ff, "-hide_banner", "-encoders"], capture_output=True, text=True, timeout=20).stdout
    except Exception:
        return set()
    names = set()
    for line in out.splitlines():
        parts = line.split()
        if len(parts) >= 2 and re.fullmatch(r"[VAS.][F.][S.][X.][B.][D.]", parts[0]):
            names.add(parts[1])
    return names


def deps():
    y = ytdlp_cmd()
    version = None
    if y:
        try:
            version = subprocess.run(y + ["--version"], capture_output=True, text=True, timeout=20).stdout.strip()
        except Exception:
            pass
    enc = ffmpeg_encoders()
    have_ff = enc is not None

    def ok(spec):
        if spec.get("native"):
            return True
        return have_ff and (spec["enc"] in (enc or set()))

    return {
        "ytdlp": bool(y), "ytdlp_version": version, "ffmpeg": have_ff,
        "video": [{"id": k, "label": v["label"], "ext": v["ext"], "note": v.get("note", ""), "ok": ok(v)} for k, v in VIDEO.items()],
        "audio": [{"id": k, "label": v["label"], "ext": v["ext"], "lossless": v.get("lossless", False), "ok": have_ff and v["enc"] in (enc or set())} for k, v in AUDIO.items()],
        "video_qualities": VIDEO_QUALITIES, "audio_qualities": AUDIO_QUALITIES,
        "default_dir": DEFAULT_OUT, "platform": sys.platform,
    }


def fmt_dur(sec):
    if not sec:
        return ""
    sec = int(sec)
    h, r = divmod(sec, 3600)
    m, s = divmod(r, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def valid_url(u):
    return isinstance(u, str) and re.match(r"^https?://[^\s]+$", u.strip()) is not None


def unique_path(folder, name):
    p = Path(folder) / name
    if not p.exists():
        return p
    stem, suf = p.stem, p.suffix
    i = 1
    while True:
        q = Path(folder) / f"{stem} ({i}){suf}"
        if not q.exists():
            return q
        i += 1


def get_info(url, playlist):
    y = ytdlp_cmd()
    if not y:
        raise RuntimeError("yt-dlp belum terpasang")
    cmd = y + ["-J", "--no-warnings", "--yes-playlist" if playlist else "--no-playlist"]
    if playlist:
        cmd.append("--flat-playlist")
    cmd += ["--", url]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    if r.returncode != 0:
        raise RuntimeError((r.stderr.strip().splitlines() or ["Gagal membaca info video"])[-1])
    d = json.loads(r.stdout)
    is_pl = d.get("_type") == "playlist"
    entries = d.get("entries") or []
    heights = sorted({f["height"] for f in (d.get("formats") or []) if f.get("height") and f.get("vcodec") not in (None, "none")}, reverse=True)
    thumb = d.get("thumbnail") or ""
    if not thumb and entries:
        thumb = (entries[0] or {}).get("thumbnail") or ""
    return {
        "title": d.get("title") or "", "uploader": d.get("uploader") or d.get("channel") or "",
        "duration": fmt_dur(d.get("duration")), "thumbnail": thumb, "heights": heights,
        "is_playlist": is_pl, "count": len(entries) if is_pl else 1,
    }


# ---------------------------------------------------------------- job unduh
JOBS = {}
JOBS_LOCK = threading.Lock()


class Job:
    def __init__(self, params):
        self.id = uuid.uuid4().hex[:10]
        self.params = params
        self.status = "queued"   # queued | downloading | converting | done | error | cancelled
        self.percent = 0.0
        self.message = "Menunggu..."
        self.files = []
        self.error = ""
        self.proc = None
        self.cancel = False
        self.title = ""

    def view(self):
        return {"id": self.id, "status": self.status, "percent": round(self.percent, 1), "message": self.message,
                "files": self.files, "error": self.error, "title": self.title}


def duration_of(path):
    fp = shutil.which("ffprobe")
    if not fp:
        return 0
    try:
        out = subprocess.run([fp, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)],
                             capture_output=True, text=True, timeout=30).stdout.strip()
        return float(out)
    except Exception:
        return 0


def build_ytdlp_args(p, tmp):
    mode, fmt, q = p["mode"], p["format"], p["quality"]
    args = ["--newline", "--no-colors", "--windows-filenames", "--no-mtime", "--no-warnings",
            "-o", str(Path(tmp) / "%(title).120B [%(id)s].%(ext)s"),
            "--yes-playlist" if p.get("playlist") else "--no-playlist"]
    if mode == "audio":
        args += ["-f", "bestaudio/best"]
    else:
        sort = [] if q == "best" else [f"res:{q}"]
        if fmt == "mp4":
            sort += ["vcodec:h264", "acodec:m4a"]
        elif fmt == "webm":
            sort += ["vcodec:vp9", "acodec:opus"]
        args += ["-f", "bv*+ba/b"]
        if sort:
            args += ["-S", ",".join(sort)]
        args += ["--merge-output-format", fmt if fmt in ("mp4", "mkv", "webm") else "mkv"]
    return args


def run_job(job):
    p = job.params
    tmp = tempfile.mkdtemp(prefix="ytdl-")
    out_dir = Path(os.path.expanduser(p.get("out") or DEFAULT_OUT))
    try:
        out_dir.mkdir(parents=True, exist_ok=True)
        y = ytdlp_cmd()
        if not y:
            raise RuntimeError("yt-dlp belum terpasang (brew install yt-dlp)")
        mode, fmt = p["mode"], p["format"]
        spec = (AUDIO if mode == "audio" else VIDEO)[fmt]
        needs_convert = not spec.get("native")
        if needs_convert and not shutil.which("ffmpeg"):
            raise RuntimeError("ffmpeg belum terpasang (brew install ffmpeg)")
        dl_weight = 0.65 if needs_convert else 1.0

        cmd = y + build_ytdlp_args(p, tmp) + ["--", p["url"]]
        job.status, job.message = "downloading", "Mengunduh..."
        job.proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
        expected = 1 if mode == "audio" else 2
        item_i, item_n, stream = 1, 1, 0
        tail = []
        for line in job.proc.stdout:
            line = line.rstrip()
            if line:
                tail = (tail + [line])[-8:]
            m = re.search(r"Downloading item (\d+) of (\d+)", line)
            if m:
                item_i, item_n, stream = int(m.group(1)), int(m.group(2)), 0
                job.message = f"Mengunduh video {item_i} dari {item_n}..."
            if "[download] Destination:" in line:
                stream += 1
            m = re.search(r"\[download\]\s+([\d.]+)%.*?(?:at\s+(\S+))?\s*(?:ETA\s+(\S+))?$", line)
            if m:
                pct = float(m.group(1))
                frac = min(1.0, (max(stream - 1, 0) + pct / 100.0) / expected)
                job.percent = ((item_i - 1 + frac) / item_n) * 100 * dl_weight
                extra = " · ".join(x for x in (m.group(2), ("sisa " + m.group(3)) if m.group(3) else None) if x and x != "Unknown")
                job.message = f"Mengunduh {item_i}/{item_n} · {pct:.0f}%" + (f" · {extra}" if extra else "")
            if job.cancel:
                break
        job.proc.wait()
        if job.cancel:
            job.status, job.message = "cancelled", "Dibatalkan"
            return
        if job.proc.returncode != 0:
            msg = next((l for l in reversed(tail) if "ERROR" in l), tail[-1] if tail else "unduhan gagal")
            raise RuntimeError(msg.replace("ERROR: ", ""))

        files = sorted([f for f in Path(tmp).iterdir() if f.is_file() and f.suffix not in (".part", ".ytdl", ".json", ".temp")],
                       key=lambda f: f.name)
        if not files:
            raise RuntimeError("Tidak ada file hasil unduhan")
        for idx, f in enumerate(files):
            if job.cancel:
                job.status, job.message = "cancelled", "Dibatalkan"
                return
            job.title = f.stem
            dest = unique_path(out_dir, f.stem + "." + spec["ext"])
            if not needs_convert:
                # format native: cukup pindahkan (ekstensi mengikuti hasil merge yt-dlp)
                dest = unique_path(out_dir, f.name if f.suffix.lstrip(".").lower() != spec["ext"] else dest.name)
                shutil.move(str(f), str(dest))
                job.files.append(str(dest))
                continue
            convert(job, f, dest, spec, p, idx, len(files), dl_weight)
            if job.status == "cancelled":
                return
            job.files.append(str(dest))
        job.percent, job.status = 100.0, "done"
        job.message = f"Selesai · {len(job.files)} file"
    except Exception as e:  # noqa: BLE001
        job.status, job.error, job.message = "error", str(e), "Gagal"
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def convert(job, src, dest, spec, p, idx, total, dl_weight):
    job.status = "converting"
    ff = shutil.which("ffmpeg")
    args = list(spec["args"])
    if p["mode"] == "audio" and not spec.get("lossless") and p["quality"].isdigit():
        args += ["-b:a", p["quality"] + "k"]
    pre = ["-vn"] if p["mode"] == "audio" else []
    if p["mode"] == "video" and spec["ext"] != "gif":
        # lebar/tinggi harus genap untuk sebagian besar codec
        args += ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2"]
    dur = duration_of(src)
    cmd = [ff, "-y", "-hide_banner", "-loglevel", "error", "-progress", "pipe:1", "-nostats", "-i", str(src)] + pre + args + [str(dest)]
    job.proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, bufsize=1)
    err = []
    t = threading.Thread(target=lambda: err.extend(job.proc.stderr.readlines()), daemon=True)
    t.start()
    for line in job.proc.stdout:
        if job.cancel:
            job.proc.kill()
            break
        m = re.match(r"out_time_(?:us|ms)=(\d+)", line)
        if m and dur:
            frac = min(1.0, int(m.group(1)) / 1e6 / dur)
            job.percent = (dl_weight + (1 - dl_weight) * ((idx + frac) / total)) * 100
            job.message = f"Mengonversi ke {spec['label']} · {frac * 100:.0f}%"
    job.proc.wait()
    t.join(timeout=2)
    if job.cancel:
        dest.unlink(missing_ok=True)
        job.status, job.message = "cancelled", "Dibatalkan"
        return
    if job.proc.returncode != 0:
        dest.unlink(missing_ok=True)
        raise RuntimeError("ffmpeg gagal: " + (" ".join(err).strip().splitlines() or ["?"])[-1])


# ---------------------------------------------------------------- HTTP
STATE = {"last_ping": time.time(), "pinged": False, "port": DEFAULT_PORT}


class Handler(BaseHTTPRequestHandler):
    server_version = "ytdl/1.0"

    def log_message(self, *a):
        pass

    def _host_ok(self):
        host = (self.headers.get("Host") or "").split(":")[0]
        return host in ("127.0.0.1", "localhost")

    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self._host_ok():
            return self._send(403, {"error": "forbidden"})
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            return self._send(200, (HERE / "index.html").read_bytes(), "text/html; charset=utf-8")
        if path == "/api/health":
            return self._send(200, {"app": "ytdl"})
        if path == "/api/ping":
            STATE["last_ping"], STATE["pinged"] = time.time(), True
            return self._send(200, {"ok": True})
        if path == "/api/deps":
            return self._send(200, deps())
        m = re.fullmatch(r"/api/job/(\w+)", path)
        if m:
            j = JOBS.get(m.group(1))
            return self._send(200, j.view()) if j else self._send(404, {"error": "tidak ada"})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        if not self._host_ok() or "application/json" not in (self.headers.get("Content-Type") or ""):
            return self._send(403, {"error": "forbidden"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            return self._send(400, {"error": "JSON tidak valid"})
        path = self.path.split("?")[0]
        try:
            if path == "/api/info":
                if not valid_url(body.get("url")):
                    return self._send(400, {"error": "URL tidak valid"})
                return self._send(200, get_info(body["url"].strip(), bool(body.get("playlist"))))
            if path == "/api/download":
                mode = body.get("mode")
                table = AUDIO if mode == "audio" else VIDEO if mode == "video" else None
                if table is None or body.get("format") not in table or not valid_url(body.get("url")):
                    return self._send(400, {"error": "Parameter tidak valid"})
                q = str(body.get("quality") or "best")
                if q not in (AUDIO_QUALITIES if mode == "audio" else VIDEO_QUALITIES):
                    q = "best" if mode == "video" else "192"
                job = Job({"url": body["url"].strip(), "mode": mode, "format": body["format"], "quality": q,
                           "playlist": bool(body.get("playlist")), "out": body.get("out") or ""})
                with JOBS_LOCK:
                    JOBS[job.id] = job
                threading.Thread(target=run_job, args=(job,), daemon=True).start()
                return self._send(200, {"id": job.id})
            if path == "/api/cancel":
                j = JOBS.get(body.get("id"))
                if j:
                    j.cancel = True
                    if j.proc and j.proc.poll() is None:
                        j.proc.kill()
                return self._send(200, {"ok": True})
            if path == "/api/open":
                target = os.path.expanduser(body.get("path") or DEFAULT_OUT)
                os.makedirs(target if os.path.isdir(target) else os.path.dirname(target), exist_ok=True)
                if sys.platform == "darwin":
                    subprocess.Popen(["open", "-R", target] if os.path.isfile(target) else ["open", target])
                elif shutil.which("xdg-open"):
                    subprocess.Popen(["xdg-open", target if os.path.isdir(target) else os.path.dirname(target)])
                return self._send(200, {"ok": True})
            if path == "/api/update":
                return self._send(200, update_ytdlp())
        except subprocess.TimeoutExpired:
            return self._send(500, {"error": "Waktu habis. Periksa koneksi internet."})
        except Exception as e:  # noqa: BLE001
            return self._send(500, {"error": str(e)})
        self._send(404, {"error": "not found"})


def update_ytdlp():
    y = ytdlp_cmd()
    brew = shutil.which("brew")
    if y and brew and os.path.realpath(y[0]).startswith(os.path.realpath(os.path.dirname(os.path.dirname(brew)))):
        r = subprocess.run([brew, "upgrade", "yt-dlp"], capture_output=True, text=True, timeout=600)
    elif y:
        r = subprocess.run(y + ["-U"], capture_output=True, text=True, timeout=300)
    else:
        return {"ok": False, "output": "yt-dlp belum terpasang"}
    return {"ok": r.returncode == 0, "output": (r.stdout + r.stderr).strip()[-600:]}


def watchdog():
    """Keluar otomatis bila tab browser sudah ditutup dan tidak ada unduhan berjalan."""
    while True:
        time.sleep(5)
        busy = any(j.status in ("queued", "downloading", "converting") for j in list(JOBS.values()))
        idle = time.time() - STATE["last_ping"]
        if not busy and idle > (240 if STATE["pinged"] else 180):
            os._exit(0)


def main():
    port = DEFAULT_PORT
    if "--port" in sys.argv:
        port = int(sys.argv[sys.argv.index("--port") + 1])
    url = f"http://127.0.0.1:{port}/"
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    except OSError:
        # sudah berjalan? cukup buka browser.
        try:
            if json.loads(urlopen(url + "api/health", timeout=2).read()).get("app") == "ytdl":
                if "--open" in sys.argv:
                    webbrowser.open(url)
                return
        except Exception:
            pass
        srv = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        url = f"http://127.0.0.1:{srv.server_address[1]}/"
    print("YouTube Downloader berjalan di", url, flush=True)
    threading.Thread(target=watchdog, daemon=True).start()
    if "--open" in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
