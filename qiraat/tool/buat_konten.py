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
    {"id": "bayati", "nama": "Bayati", "arab": "بياتي", "tersedia": True,
     "karakter": "Lembut, tenang, dan mengalir.",
     "penggunaan": "Lazim dipakai sebagai lagu pembuka dan penutup tilawah mujawwad.",
     "tingkatan": bayati},
]
for id_, nama, arab, tk in [
    ("shoba", "Shoba", "صبا", t("Awal maqam", "Asyiran", "Ajami", "Quflah bustanjar")),
    ("hijaz", "Hijaz", "حجاز", t("Awal maqam", "Hijaz kar", "Hijaz kar-kur")),
    ("nahawand", "Nahawand", "نهاوند", t("Awal maqam", "Nawa", "Jawab", "Quflah mahur")),
    ("rost", "Rost", "رست", t("Awal maqam", "Nawa", "Jawab")),
    ("jiharkah", "Jiharkah", "جهاركاه", t("Awal maqam", "Nawa", "Jawab")),
    ("sikah", "Sikah", "سيكاه", t("Awal maqam", "Iraqi", "Turki", "Raml")),
]:
    lagu.append({"id": id_, "nama": nama, "arab": arab, "tersedia": False,
                 "karakter": "", "penggunaan": "", "tingkatan": tk})

konten = {
    "lagu": lagu,
    "tartil": [{"id": "naba-bayati", "surah": 78, "jumlahAyat": 40,
                "namaSurah": "An-Naba'", "arab": "النبأ", "lagu": "bayati"}],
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
