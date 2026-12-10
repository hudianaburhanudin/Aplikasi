"""Tabel format, pengaturan lanjutan (codec/bitrate/fps/audio) dan estimasi ukuran file."""

# ------------------------------------------------------------------ codec
VCODECS = {  # id: (encoder ffmpeg, label)
    "h264":  ("libx264",    "H.264 / AVC"),
    "h265":  ("libx265",    "H.265 / HEVC"),
    "vp9":   ("libvpx-vp9", "VP9"),
    "mpeg4": ("mpeg4",      "MPEG-4 Part 2"),
    "mpeg2": ("mpeg2video", "MPEG-2"),
    "mpeg1": ("mpeg1video", "MPEG-1"),
    "wmv2":  ("wmv2",       "WMV 8"),
    "theora": ("libtheora", "Theora"),
}
ACODECS = {
    "aac":    ("aac",        "AAC"),
    "mp3":    ("libmp3lame", "MP3"),
    "opus":   ("libopus",    "Opus"),
    "vorbis": ("libvorbis",  "Vorbis"),
    "ac3":    ("ac3",        "AC-3 (Dolby)"),
    "mp2":    ("mp2",        "MP2"),
    "flac":   ("flac",       "FLAC (lossless)"),
    "wmav2":  ("wmav2",      "WMA"),
}
PRESETS = ["ultrafast", "superfast", "veryfast", "faster", "fast", "medium", "slow"]
VP9_CPU = {"ultrafast": 5, "superfast": 5, "veryfast": 4, "faster": 3, "fast": 2, "medium": 1, "slow": 0}
FPS_CHOICES = (15, 24, 25, 30, 50, 60)
ASR_CHOICES = (48000, 44100, 32000, 22050)

# ------------------------------------------------------------------ format
# native=True: yt-dlp menghasilkan langsung (tanpa re-encode) selama tidak ada pengaturan lanjutan
# vcs/acs : codec yang boleh dipakai di kontainer itu (yang pertama = bawaan)
# ad      : bawaan audio khusus (abr kbps, asr Hz)
VIDEO = {
    "mp4":   {"label": "MP4 (H.264)", "ext": "mp4", "native": True, "note": "Paling kompatibel (QuickTime, iPhone)",
              "vcs": ["h264", "h265", "mpeg4"], "acs": ["aac", "mp3", "ac3"], "mux": ["-movflags", "+faststart"]},
    "mkv":   {"label": "MKV", "ext": "mkv", "native": True, "note": "Tanpa re-encode, semua codec",
              "vcs": ["h264", "h265", "vp9", "mpeg4", "mpeg2"], "acs": ["aac", "mp3", "opus", "vorbis", "ac3", "flac"], "mux": []},
    "webm":  {"label": "WebM (VP9/Opus)", "ext": "webm", "native": True, "note": "Tanpa re-encode",
              "vcs": ["vp9"], "acs": ["opus", "vorbis"], "mux": []},
    "mov":   {"label": "MOV", "ext": "mov", "vcs": ["h264", "h265", "mpeg4"], "acs": ["aac", "mp3", "ac3"], "mux": []},
    "m4v":   {"label": "M4V", "ext": "m4v", "vcs": ["h264", "h265", "mpeg4"], "acs": ["aac", "mp3", "ac3"], "mux": ["-f", "mp4"]},
    "mpeg2": {"label": "MPEG-2 (.mpg)", "ext": "mpg", "note": "MPEG-2 video + MP2 audio",
              "vcs": ["mpeg2"], "acs": ["mp2", "ac3"], "mux": ["-f", "mpeg"], "ad": {"abr": 224, "asr": 48000}},
    "mpeg1": {"label": "MPEG-1 (.mpg)", "ext": "mpg", "note": "MPEG-1 video + MP2 audio",
              "vcs": ["mpeg1"], "acs": ["mp2"], "mux": ["-f", "mpeg"], "ad": {"abr": 192, "asr": 44100}, "fps": 30},
    "mpeg4": {"label": "MPEG-4 Part 2 (AVI)", "ext": "avi", "note": "DivX/Xvid style",
              "vcs": ["mpeg4"], "acs": ["mp3", "aac", "ac3", "mp2"], "mux": ["-vtag", "xvid"]},
    "avi":   {"label": "AVI (H.264)", "ext": "avi", "vcs": ["h264", "mpeg4", "mpeg2"], "acs": ["mp3", "aac", "ac3", "mp2"], "mux": []},
    "wmv":   {"label": "WMV", "ext": "wmv", "vcs": ["wmv2"], "acs": ["wmav2"], "mux": []},
    "flv":   {"label": "FLV", "ext": "flv", "vcs": ["h264"], "acs": ["aac", "mp3"], "mux": [], "ad": {"abr": 128, "asr": 44100}},
    "3gp":   {"label": "3GP", "ext": "3gp", "vcs": ["mpeg4", "h264"], "acs": ["aac"], "mux": ["-f", "3gp"], "ad": {"abr": 128, "asr": 44100}},
    "ogv":   {"label": "OGV (Theora)", "ext": "ogv", "vcs": ["theora"], "acs": ["vorbis"], "mux": []},
    "ts":    {"label": "MPEG-TS (.ts)", "ext": "ts", "vcs": ["h264", "h265", "mpeg2"], "acs": ["aac", "ac3", "mp2", "mp3"], "mux": ["-f", "mpegts"]},
    "gif":   {"label": "GIF animasi", "ext": "gif", "gif": True, "vcs": [], "acs": [], "note": "Maks. 480px, 12 fps"},
}
GIF_VF = "fps=12,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse"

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
ABR_CHOICES = (64, 96, 128, 160, 192, 256, 320)

VKEYS = ("vcodec", "crf", "vbitrate", "fps", "preset")
AKEYS = ("acodec", "abitrate", "asr", "ach")


def video_default_encs(spec):
    """Encoder yang dibutuhkan agar format ini bisa dipakai tanpa pengaturan lanjutan."""
    if spec.get("gif"):
        return ["gif"]
    return [VCODECS[spec["vcs"][0]][0], ACODECS[spec["acs"][0]][0]]


# ------------------------------------------------------------------ validasi pengaturan lanjutan
def clean_adv(raw, mode, fmt):
    """Ambil hanya nilai yang sah dari input pengguna."""
    raw = raw if isinstance(raw, dict) else {}
    a = {}

    def num(k, lo, hi):
        try:
            v = int(raw.get(k))
        except (TypeError, ValueError):
            return None
        return v if lo <= v <= hi else None

    if mode == "video":
        spec = VIDEO[fmt]
        if spec.get("gif"):
            return a
        if raw.get("vcodec") in spec["vcs"]:
            a["vcodec"] = raw["vcodec"]
        v = num("vbitrate", 100, 200000)
        if v is not None:
            a["vbitrate"] = v
        else:
            v = num("crf", 10, 40)
            if v is not None:
                a["crf"] = v
        v = num("fps", 5, 120)
        if v in FPS_CHOICES:
            a["fps"] = v
        if raw.get("preset") in PRESETS:
            a["preset"] = raw["preset"]
        if raw.get("acodec") in spec["acs"] or raw.get("acodec") == "none":
            a["acodec"] = raw["acodec"]
        v = num("abitrate", 32, 640)
        if v is not None:
            a["abitrate"] = v
    v = num("asr", 8000, 192000)
    if v in ASR_CHOICES:
        a["asr"] = v
    v = num("ach", 1, 2)
    if v:
        a["ach"] = v
    return a


def is_native_copy(mode, fmt, adv, src_ok=True):
    """(salin_video, salin_audio) untuk format native tanpa pengaturan terkait.
    src_ok=False bila file sumber bukan kontainer target (mis. yt-dlp jatuh ke MKV): wajib re-encode."""
    if mode != "video" or not VIDEO[fmt].get("native") or not src_ok:
        return False, False
    return (not any(k in adv for k in VKEYS)), (not any(k in adv for k in AKEYS))


def needs_ffmpeg(mode, fmt, adv, src_ok=True):
    if mode == "audio":
        return True
    if not VIDEO[fmt].get("native"):
        return True
    vc, ac = is_native_copy(mode, fmt, adv, src_ok)
    return not (vc and ac)


# ------------------------------------------------------------------ argumen ffmpeg
def _q_from_crf(crf, lo, hi, inverted=False):
    """Petakan CRF 14..35 (kecil=bagus) ke skala qscale codec lama."""
    t = (min(max(crf, 14), 35) - 14) / 21.0
    if inverted:  # makin besar makin bagus (Theora)
        return max(lo, min(hi, round(hi - t * (hi - lo))))
    return max(lo, min(hi, round(lo + t * (hi - lo))))


def vcodec_args(vc, adv, spec):
    enc = VCODECS[vc][0]
    crf = adv.get("crf", 20)
    vb = adv.get("vbitrate")
    preset = adv.get("preset", "veryfast")
    a = ["-c:v", enc]
    if vc == "h264":
        a += ["-preset", preset, "-pix_fmt", "yuv420p"] + (["-b:v", f"{vb}k"] if vb else ["-crf", str(crf)])
    elif vc == "h265":
        a += ["-preset", preset, "-pix_fmt", "yuv420p", "-x265-params", "log-level=error"]
        a += ["-b:v", f"{vb}k"] if vb else ["-crf", str(min(crf + 4, 40))]
        if spec["ext"] in ("mp4", "m4v", "mov"):
            a += ["-tag:v", "hvc1"]  # agar QuickTime/iPhone mau memutar
    elif vc == "vp9":
        a += ["-pix_fmt", "yuv420p", "-row-mt", "1", "-deadline", "good", "-cpu-used", str(VP9_CPU[preset])]
        a += ["-b:v", f"{vb}k"] if vb else ["-crf", str(min(crf + 10, 63)), "-b:v", "0"]
    elif vc in ("mpeg4", "mpeg2", "mpeg1"):
        if vc != "mpeg4":
            a += ["-pix_fmt", "yuv420p"]
        a += ["-b:v", f"{vb}k"] if vb else ["-q:v", str(_q_from_crf(crf, 2, 10))]
    elif vc == "wmv2":
        a += ["-b:v", f"{vb or 3000}k"]
    elif vc == "theora":
        a += ["-b:v", f"{vb}k"] if vb else ["-q:v", str(_q_from_crf(crf, 3, 10, inverted=True))]
    return a


def acodec_args(ac, adv, spec):
    enc = ACODECS[ac][0]
    a = ["-c:a", enc]
    ad = spec.get("ad", {})
    if ac != "flac":
        cap = {"ac3": 640, "mp2": 384, "mp3": 320}.get(ac, 512)
        a += ["-b:a", f"{min(adv.get('abitrate') or ad.get('abr') or 192, cap)}k"]
    asr = adv.get("asr") or ad.get("asr")
    if ac == "opus":
        asr = None  # libopus hanya menerima 48k/24k/16k/12k/8k: biarkan ffmpeg memilih
    elif ac == "ac3" and asr and asr < 32000:
        asr = 48000
    if asr:
        a += ["-ar", str(asr)]
    if adv.get("ach"):
        a += ["-ac", str(adv["ach"])]
    return a


def video_ffmpeg_args(fmt, adv, src_ok=True):
    spec = VIDEO[fmt]
    if spec.get("gif"):
        return ["-vf", GIF_VF, "-an"]
    vcopy, acopy = is_native_copy("video", fmt, adv, src_ok)
    args = []
    if vcopy:
        args += ["-c:v", "copy"]
    else:
        args += vcodec_args(adv.get("vcodec") or spec["vcs"][0], adv, spec)
        fps = adv.get("fps") or spec.get("fps")
        if fps:
            if spec["vcs"][0] == "mpeg1" and fps not in (24, 25, 30, 50, 60):
                fps = 30
            args += ["-r", str(fps)]
        args += ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2"]  # lebar/tinggi harus genap
    ac = adv.get("acodec")
    if ac == "none":
        args += ["-an"]
    elif acopy:
        args += ["-c:a", "copy"]
    else:
        args += acodec_args(ac or spec["acs"][0], adv, spec)
    return args + spec.get("mux", [])


def audio_ffmpeg_args(fmt, quality, adv):
    spec = AUDIO[fmt]
    args = list(spec["args"])
    if not spec.get("lossless") and str(quality).isdigit():
        args += ["-b:a", f"{quality}k"]
    if adv.get("asr") and fmt != "opus":
        args += ["-ar", str(adv["asr"])]
    if adv.get("ach"):
        args += ["-ac", str(adv["ach"])]
    return args


# ------------------------------------------------------------------ estimasi ukuran
# bits-per-pixel-per-frame pada CRF 20 (setara x264); turun 2x tiap +6 CRF
BPP = {"h264": 0.085, "h265": 0.050, "vp9": 0.055, "mpeg4": 0.16, "mpeg2": 0.25, "mpeg1": 0.30, "wmv2": 0.22, "theora": 0.13}
OVERHEAD = 1.012


def family(vc):
    vc = (vc or "").lower()
    if vc.startswith(("avc", "h264")):
        return "h264"
    if vc.startswith(("vp9", "vp09")):
        return "vp9"
    if vc.startswith("av01"):
        return "av1"
    if vc.startswith(("hev", "hvc", "h265")):
        return "h265"
    return vc


def reduce_formats(d):
    dur = d.get("duration") or 0
    out = []
    for f in d.get("formats") or []:
        size = f.get("filesize") or f.get("filesize_approx")
        tbr = f.get("tbr") or ((f.get("vbr") or 0) + (f.get("abr") or 0)) or None
        out.append({
            "h": f.get("height"), "w": f.get("width"), "fps": f.get("fps"),
            "vc": family(f.get("vcodec")) if f.get("vcodec") not in (None, "none") else None,
            "ac": f.get("acodec") if f.get("acodec") not in (None, "none") else None,
            "ext": f.get("ext"), "abr": f.get("abr"),
            "size": int(size) if size else (int(tbr * 125 * dur) if tbr and dur else 0),
            "known": bool(size), "tbr": tbr,
        })
    return {"duration": dur, "formats": out}


def human_codec(vc):
    return VCODECS[vc][1] if vc in VCODECS else (vc or "").upper()


def estimate(info, mode, fmt, quality, adv):
    dur = info.get("duration") or 0
    fl = info.get("formats") or []
    if not dur or not fl:
        return {"bytes": None, "note": "Ukuran tidak dapat diperkirakan untuk video ini."}

    vids = [f for f in fl if f["vc"] and f.get("h")]
    vonly = [f for f in vids if not f["ac"]]
    auds = [f for f in fl if f["ac"] and not f["vc"]]

    def pick_audio(prefer_ext=None):
        if not auds:
            return None
        return max(auds, key=lambda f: ((f["ext"] == prefer_ext) if prefer_ext else 0, f.get("abr") or f.get("tbr") or 0))

    # ---- hanya audio
    if mode == "audio":
        spec = AUDIO[fmt]
        ch = adv.get("ach") or 2
        if spec.get("lossless"):
            rate = adv.get("asr") or 48000
            raw = rate * ch * 2 * dur
            total = raw * (0.6 if fmt in ("flac", "alac") else 1.0)
            desc = f"{spec['label']} lossless · {rate / 1000:g} kHz"
        else:
            kb = int(quality) if str(quality).isdigit() else 192
            total = kb * 125 * dur
            desc = f"{spec['label']} {kb} kbps"
        return {"bytes": int(total * OVERHEAD), "video": 0, "audio": int(total), "exact": False, "desc": desc}

    # ---- video
    spec = VIDEO[fmt]
    cap = None if quality == "best" else int(quality)
    pool = vonly or vids
    if not pool:
        return {"bytes": None, "note": "Ukuran tidak dapat diperkirakan untuk video ini."}
    under = [f for f in pool if cap is None or f["h"] <= cap]
    if under:
        top_h = max(f["h"] for f in under)
        cand = [f for f in under if f["h"] == top_h]
    else:
        low = min(f["h"] for f in pool)
        cand = [f for f in pool if f["h"] == low]
    want = {"mp4": "h264", "m4v": "h264", "mov": "h264", "webm": "vp9"}.get(fmt)
    vf = max(cand, key=lambda f: ((f["vc"] == want) if want else 0, f["size"] or 0))
    af = None
    if vf["ac"] is None:
        af = pick_audio({"mp4": "m4a", "m4v": "m4a", "mov": "m4a", "webm": "webm"}.get(fmt))
    w, h = (vf["w"] or 16 * vf["h"] // 9) // 2 * 2, vf["h"] // 2 * 2
    src_fps = vf.get("fps") or 30

    if spec.get("gif"):
        gw = min(480, w)
        gh = int(gw * h / max(w, 1))
        vbytes = gw * gh * 12 * dur * 0.06
        return {"bytes": int(vbytes), "video": int(vbytes), "audio": 0, "exact": False,
                "desc": f"GIF {gw}×{gh} · 12 fps (sangat kasar)"}

    vcopy, acopy = is_native_copy("video", fmt, adv)
    parts, exact = [], True
    if vcopy:
        vbytes = vf["size"]
        exact = exact and vf["known"]
        parts.append(f"{vf['h']}p · {human_codec(vf['vc'])} (tanpa re-encode)")
    else:
        vc = adv.get("vcodec") or spec["vcs"][0]
        fps = adv.get("fps") or spec.get("fps") or min(src_fps, 60)
        if adv.get("vbitrate"):
            kbps = adv["vbitrate"]
        elif vc == "wmv2":
            kbps = 3000
        else:
            crf = adv.get("crf", 20)
            kbps = w * h * fps * BPP.get(vc, 0.1) * 2 ** ((20 - crf) / 6.0) / 1000
            if vf.get("tbr"):
                kbps = min(kbps, vf["tbr"] * 4)  # re-encode jarang jauh melebihi sumber
        vbytes = kbps * 125 * dur
        exact = False
        parts.append(f"{w}×{h} · {fps:g} fps · {human_codec(vc)}" + (f" {kbps / 1000:.1f} Mbps" if kbps >= 1000 else f" {kbps:.0f} kbps"))

    ac = adv.get("acodec")
    if ac == "none":
        abytes = 0
        parts.append("tanpa audio")
    elif acopy:
        abytes = af["size"] if af else 0  # tanpa af: audio sudah menyatu di stream video
        if af:
            exact = exact and af["known"]
        parts.append("audio asli")
    else:
        ac = ac or spec["acs"][0]
        ch = adv.get("ach") or 2
        if ac == "flac":
            abytes = (adv.get("asr") or 48000) * ch * 2 * dur * 0.6
            parts.append("FLAC")
        else:
            kb = adv.get("abitrate") or spec.get("ad", {}).get("abr") or 192
            abytes = kb * 125 * dur
            parts.append(f"{ACODECS[ac][1]} {kb} kbps")
        exact = False
    total = (vbytes + abytes) * OVERHEAD
    return {"bytes": int(total), "video": int(vbytes), "audio": int(abytes), "exact": exact, "desc": " + ".join(parts)}
