# Tetap On

Menjaga MacBook tetap menyala (musik, unduhan, server, SSH tetap jalan) walau layar ditutup.

## Pakai

```bash
./tetap-on.sh on          # aktifkan
./tetap-on.sh off         # kembali normal
./tetap-on.sh status      # cek kondisi
./tetap-on.sh timer 120   # aktif 2 jam lalu mati otomatis
```

Perlu password admin (sudo). Cara kerjanya: `sudo pmset -a disablesleep 1`.

## Jadikan aplikasi (.app) yang bisa diklik

```bash
osacompile -o "Tetap On.app" -e 'do shell script "/usr/bin/pmset -g | grep -q \"SleepDisabled.*1\" && pmset -a disablesleep 0 || pmset -a disablesleep 1" with administrator privileges
display notification (do shell script "pmset -g | awk \"/SleepDisabled/{print \\$2}\"") with title "Tetap On" subtitle "1 = aktif, 0 = mati"'
```

Klik aplikasi sekali untuk menyalakan, klik lagi untuk mematikan.

## Catatan
- Jangan masukkan MacBook ke tas saat aktif: bisa panas dan baterai cepat habis.
- Alternatif tanpa sudo: `caffeinate -s` (hanya saat tersambung charger, dan butuh monitor eksternal agar tidak tidur saat lid ditutup).
- Jika lupa mematikan: `sudo pmset -a disablesleep 0`.
