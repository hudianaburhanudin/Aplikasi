#!/usr/bin/env python3
"""Membangun kitab.js dari file Word 'fathul-qorib-mukharrak-lengkap.docx' (Maktabah).
Pakai:  python3 -I tools/build-data.py  /path/ke/mukharrak.docx  kitab.js
Gaya Word yang dipakai: Judul1 = kitab, Judul2 = fasal/bab, TOC* diabaikan."""
import sys, re, json, zipfile, html

src, dst = sys.argv[1], sys.argv[2]
xml = zipfile.ZipFile(src).read("word/document.xml").decode("utf8")
rows = []
for p in re.findall(r"<w:p[ >].*?</w:p>", xml, re.S):
    st = re.search(r'<w:pStyle w:val="([^"]+)"', p)
    st = st.group(1) if st else ""
    t = html.unescape("".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", p))).strip()
    t = re.sub(r"\s+", " ", t)
    if t and not st.startswith("TOC"):
        rows.append((st, t))

kitab = []
for st, t in rows:
    if st == "Judul1":
        if "فِهْرِسُ" in t:          # daftar isi di akhir
            break
        kitab.append({"t": t, "f": []})
    elif not kitab:
        continue                      # halaman judul
    elif st == "Judul2":
        kitab[-1]["f"].append({"t": t, "p": []})
    else:
        if not kitab[-1]["f"]:
            kitab[-1]["f"].append({"t": "Pembuka " + kitab[-1]["t"], "p": []})
        kitab[-1]["f"][-1]["p"].append(t)

n = sum(len(p) for k in kitab for f in k["f"] for p in f["p"])
words = sum(len(p.split()) for k in kitab for f in k["f"] for p in f["p"])
with open(dst, "w", encoding="utf8") as o:
    o.write("/* Fathul Qorib (Maktabah) - berharakat penuh. Dibuat oleh tools/build-data.py */\n")
    o.write("window.KITAB=" + json.dumps(kitab, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(kitab), "kitab,", sum(len(k["f"]) for k in kitab), "fasal,", words, "kata,", n, "karakter")
