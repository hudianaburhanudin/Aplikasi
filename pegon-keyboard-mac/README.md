# Pegon Indonesia — keyboard macOS

Layout keyboard untuk Mac yang mengetik pegon Indonesia (kaidah skill `pegon-indonesia`, gaya Terjemah Imrithi).
Ketik dengan huruf Latin, keluar pegon: `j` = ج, `su` = سو, `bahasa` = باهاسا.

## Pasang
1. Salin folder ini ke Mac, lalu klik dua kali `install.command` (atau `bash install.command`).
   Manual: salin `Pegon Indonesia.bundle` ke `~/Library/Keyboard Layouts/`.
2. **Log out lalu login** (wajib agar macOS membaca layout baru).
3. Pengaturan Sistem → Papan Ketik → Sumber Masukan → Edit → **+** → Arab → **Pegon Indonesia**.
4. Ganti sumber masukan dari menu bar, atau tombol 🌐/Ctrl+Space.

Copot: `uninstall.command`.

## Peta tombol
| Ketik | Hasil | Ketik | Hasil |
|---|---|---|---|
| a | ا (awal kata أ) | b t s d k l m r h z | ب ت س د ك ل م ر ه ز |
| i | ي (awal إي; setelah vokal ئي) | j | ج |
| u | و (awal أو; setelah vokal ؤ) | c | چ |
| o | و (awal أو) | g | گ |
| e | pepet: tidak ditulis (awal kata ا) | p | ڤ |
| **E** (Shift+e) | e taling = ي (bisa/beda: `bEda`) | f / v | ف |
| ng | ڠ (ketik `n` lalu `g`) | q / x | ق / خ |
| ny | ۑ (ketik `n` lalu `y`) | w / y | و / ي |
| n | ن | `,` `;` `?` | ، ؛ ؟ |
| 0–9 | ٠–٩ | Option+0–9 | angka Latin |

Huruf Arab (Shift): A ع · H ح · S ش · D ض · T ط · Z ظ · C ث · G غ · R ذ · J ژ · O ء · I ئ · U/W ؤ.
Option: a آ · s ص · h ة · t ط · d ض · z ظ · q ء · g غ · c ث · r ذ · x خ · j ژ.
Cmd/Ctrl tetap QWERTY, jadi pintasan (⌘C, ⌘V, Ctrl+C) normal.

## Contoh
`bahasa` باهاسا · `masih` ماسيه · `nyata` ۑاتا · `menyimpang` مۑيمڤاڠ · `yaitu` يائيتو · `kalau` كالاؤ ·
`dengan` دڠان · `contoh` چونتوه · `hukumnya` هوكومۑا · `itu` إيتو · `untuk` أونتوك · `mencakup` منچاكوڤ

## Catatan perilaku
- Huruf `n` tertunda sampai tombol berikutnya (supaya `ng`/`ny` bisa digabung), jadi n di akhir kata baru muncul saat spasi/tanda baca diketik.
- Layout membedakan awal kata dari tengah kata lewat urutan ketikan. Setelah klik mouse/pindah kursor, ketikan pertama dianggap tengah kata sampai Anda menekan spasi.
- Setelah vokal, `u` selalu ؤ (kalau, engkau). Untuk و di akhir (atau: أتاو) ketik `atao`.
- Aturan skill yang tidak bisa otomatis: kata serapan Arab (ejaan Arab asli), akhiran/awalan khusus (مڠجيركان dst.), dan tashih musyrif. Layout hanya memetakan bunyi → huruf.
- Pepet di awal kata (mis. engkau) ditulis ا mengikuti contoh skill (اڠكاؤ). Ubah di `generate.py` (`vowel_rule`, kind `pepet`) bila ingin lain.

## Kembangkan
`python3 generate.py` membangun ulang bundle; `python3 test_layout.py` mensimulasikan pengetikan (60-an kata dari skill) tanpa perlu Mac.
Belum diuji langsung di macOS. Jika layout tidak muncul, cek `~/Library/Keyboard Layouts/` dan pastikan sudah log out/login.
