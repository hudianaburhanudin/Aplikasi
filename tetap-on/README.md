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

## Aplikasi menu bar (DMG)

Aplikasi `Tetap On.app` hidup di menu bar. Klik → **Aktifkan**; tutup layar, Mac tetap menyala.
**Berhenti otomatis** (dan Mac boleh tidur lagi) bila status termal macOS naik ke "serious" atau suhu baterai
melewati batas (default 40°C, bisa 38/40/42/45 di menu). Saat keluar dari aplikasi, pengaturan dikembalikan normal.

Pertama kali diaktifkan, macOS minta password admin sekali untuk memasang aturan sudoers sempit
(`/etc/sudoers.d/tetap-on`, hanya dua perintah `pmset -a disablesleep 1|0`). Hapus kapan saja: `sudo rm /etc/sudoers.d/tetap-on`.

Bangun DMG: di Mac jalankan `./build-dmg.sh`, atau di GitHub buka Actions → "Bangun Tetap On (DMG)" → unduh artifact.
Aplikasi tidak bertanda tangan Apple: saat pertama dibuka, klik kanan → Open.

## Pasang lewat terminal

```bash
git clone --depth 1 -b claude/serene-dirac-thrmw3 https://github.com/hudianaburhanudin/Aplikasi.git
./Aplikasi/tetap-on/install.sh
```
