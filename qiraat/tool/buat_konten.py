"""Sumber assets/konten/konten.json (boleh juga menyunting JSON-nya langsung)."""
import json, pathlib

def t(*nama): return [{"id": n.lower().replace(" ", "-"), "nama": n} for n in nama]

bayati = t("Qarar", "Nawa", "Jawab", "Jawabul jawab")
for tk, ayat, ket in zip(bayati, ["23:1", "23:2", "23:3", "23:4"], [
    "Wilayah nada rendah, lazim menjadi awal bacaan.",
    "Wilayah nada tengah, lanjutan dari qarar.",
    "Wilayah nada tinggi.",
    "Wilayah nada paling tinggi. Jangan dipaksakan; dahulukan kejelasan huruf."]):
    tk.update(ayat=ayat, ket=ket, kontur=[])

lagu = [
    {"id": "bayati", "nama": "Bayati", "arab": "بياتي", "tingkat": "Pemula",
     "karakter": "Lembut, tenang, dan mengalir.",
     "penggunaan": "Lazim dipakai sebagai lagu pembuka dan penutup tilawah mujawwad.",
     "tingkatan": bayati},
]
isi = {
    # id: (tingkat, ayat latihan usulan, karakter, penggunaan)
    "shoba": ("Pemula", "67:1 67:2 67:3 67:4", "Syahdu dan menyentuh.", "Lazim untuk ayat peringatan dan perenungan."),
    "hijaz": ("Pemula", "25:63 25:64 25:65", "Tegas, khas, dan bernuansa Arab yang kuat.", "Lazim sebagai variasi setelah Shoba."),
    "nahawand": ("Menengah", "59:21 59:22 59:23 59:24", "Lembut dan penuh perasaan.", "Lazim untuk ayat rahmat dan doa."),
    "rost": ("Menengah", "3:190 3:191 3:192", "Ringan, mantap, dan bersemangat.", "Lazim untuk ayat berita dan hukum."),
    "jiharkah": ("Mahir", "17:9 17:10 17:11", "Manis dan mengharukan.", "Lazim sebagai variasi di tengah tilawah."),
    "sikah": ("Mahir", "14:38 14:39 14:40", "Khidmat dan memohon.", "Lazim untuk ayat doa."),
}
for id_, nama, arab, tk in [
    ("shoba", "Shoba", "صبا", t("Awal maqam", "Asyiran", "Ajami", "Quflah bustanjar")),
    ("hijaz", "Hijaz", "حجاز", t("Awal maqam", "Hijaz kar", "Hijaz kar-kur")),
    ("nahawand", "Nahawand", "نهاوند", t("Awal maqam", "Nawa", "Jawab", "Quflah mahur")),
    ("rost", "Rost", "رست", t("Awal maqam", "Nawa", "Jawab")),
    ("jiharkah", "Jiharkah", "جهاركاه", t("Awal maqam", "Nawa", "Jawab")),
    ("sikah", "Sikah", "سيكاه", t("Awal maqam", "Iraqi", "Turki", "Raml")),
]:
    tingkat, ayat, karakter, penggunaan = isi[id_]
    daftar = ayat.split()
    if len(daftar) < len(tk):  # Sikah: 4 tingkatan
        daftar.append("14:41")
    for x, a in zip(tk, daftar):
        x.update(ayat=a, ket="", kontur=[])
    lagu.append({"id": id_, "nama": nama, "arab": arab, "tingkat": tingkat,
                 "karakter": karakter, "penggunaan": penggunaan, "tingkatan": tk})

konten = {
    "lagu": lagu,
    "tartil": [
        {"id": f"{slug}-{l}", "surah": n, "jumlahAyat": j, "namaSurah": nama, "arab": arab, "lagu": l}
        for slug, n, j, nama, arab, l in [
            ("naba", 78, 40, "An-Naba'", "النبأ", "bayati"),
            ("naziat", 79, 46, "An-Nazi'at", "النازعات", "shoba"),
            ("abasa", 80, 42, "'Abasa", "عبس", "hijaz"),
            ("takwir", 81, 29, "At-Takwir", "التكوير", "nahawand"),
            ("infitar", 82, 19, "Al-Infithar", "الانفطار", "rost"),
            ("mutaffifin", 83, 36, "Al-Muthaffifin", "المطففين", "jiharkah"),
            ("insyiqaq", 84, 25, "Al-Insyiqaq", "الانشقاق", "sikah"),
        ]
    ],
    "latihan": [
        {"judul": "Tajwid ringkas", "butir": [
            ["Nun sukun dan tanwin", "Izhar, idgham, iqlab, dan ikhfa'."],
            ["Mim sukun", "Ikhfa' syafawi, idgham mimi, dan izhar syafawi."],
            ["Mad", "Mad thabi'i dua harakat. Jaga panjangnya; lagu tidak boleh menambah atau menguranginya."],
            ["Qalqalah", "Lima huruf: qaf, tha, ba, jim, dal."]]},
        {"judul": "Makhraj", "butir": [
            ["Al-Jauf (rongga mulut)", "Huruf mad."],
            ["Al-Halq (tenggorokan)", "Hamzah, ha', 'ain, ha, ghain, kha."],
            ["Al-Lisan (lidah)", "Sebagian besar huruf; latih satu per satu bersama guru."],
            ["Asy-Syafatain (dua bibir)", "Fa, waw, ba, mim."],
            ["Al-Khaisyum (rongga hidung)", "Ghunnah."]]},
        {"judul": "Waqaf dan ibtida'", "butir": [
            ["Waqaf", "Berhenti pada tempat yang maknanya sempurna. Ikuti tanda waqaf pada mushaf."],
            ["Napas habis", "Bila terpaksa berhenti, ulangi dari kata yang membuat makna tersambung."],
            ["Ibtida'", "Mulai dari kata yang tidak merusak makna."]]},
        {"judul": "Adab tilawah", "butir": [
            ["Bersuci dan menghadap kiblat", "Dianjurkan."],
            ["Ta'awudz dan basmalah", "Mengawali bacaan."],
            ["Tajwid didahulukan", "Lagu mengikuti tajwid, bukan sebaliknya."],
            ["Niat", "Membaca karena Allah, bukan sekadar pujian atau lomba."]]},
    ],
}
p = pathlib.Path(__file__).parent.parent / "assets/konten/konten.json"
p.write_text(json.dumps(konten, ensure_ascii=False, indent=1))
