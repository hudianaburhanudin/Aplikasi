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
| a / i / u / o | ا / ي / و / و | b t s d k l m r h z | ب ت س د ك ل م ر ه ز |
| e | pepet: tidak ditulis | j | ج |
| **E** (Shift+e) | e taling = ي (`bEda`) | c | چ |
| ng | ڠ (ketik `n` lalu `g`) | g | گ |
| ny | ۑ (ketik `n` lalu `y`) | p | ڤ |
| n | ن | f / v | ف |
| 0-9 | ٠-٩ | q / x | ق / خ |
| `,` `;` `?`(Shift+/) | ، ؛ ؟ | w / y | و / ي |

**Awal kata (pakai Shift):** `A` = أ, `I` = إ (lalu `i` untuk إي: `Iitu` = إيتو), `U` = أو (`Untuk` = أونتوك), `Atau` = أتاو.
**Hamzah setelah vokal (pakai Option):** Option+i = ئ (selain = `selaاin` → سلا + Option+i + `i` + n = سلائين), Option+u = ؤ (kalau = `kalaOption+u`).
**Huruf Arab (Shift):** H ح · S ش · D ض · T ط · Z ظ · C ث · G غ · R ذ · J ژ · O ء · W ؤ.
**Option:** a ع · m آ · s ص · h ة · t ط · d ض · z ظ · q ء · g غ · c ث · r ذ · x خ · j ژ · angka 0-9 = angka Latin.
Cmd/Ctrl tetap QWERTY, jadi pintasan (⌘C, ⌘V, Ctrl+C) normal.

## Contoh
`bahasa` باهاسا · `nyata` ۑاتا · `menyimpang` مۑيمڤاڠ · `dengan` دڠان · `contoh` چونتوه · `hukumnya` هوكومۑا · `mencakup` منچاكوڤ · `Iitu` إيتو · `Untuk` أونتوك · `Atau` أتاو

## Catatan perilaku
- Layout sengaja sederhana (tanpa deteksi awal kata) agar stabil di Word dan aplikasi lain. Satu-satunya "tunda" adalah huruf `n`, supaya `ng`/`ny` bisa digabung; n di akhir kata baru muncul saat tombol berikutnya diketik.
- Awal kata dan hamzah diketik sendiri lewat Shift/Option (lihat di atas).
- Kata serapan Arab, ejaan khusus, dan tashih musyrif tetap manual.

## Kembangkan
`python3 generate.py` membangun ulang bundle; `python3 test_layout.py` mensimulasikan pengetikan (60-an kata dari skill) tanpa perlu Mac.
Belum diuji langsung di macOS. Jika layout tidak muncul, cek `~/Library/Keyboard Layouts/` dan pastikan sudah log out/login.
