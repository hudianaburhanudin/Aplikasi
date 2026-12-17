#!/bin/bash
# Klik dua kali di Finder, atau jalankan: bash install.command
cd "$(dirname "$0")"
DEST="$HOME/Library/Keyboard Layouts"
mkdir -p "$DEST"
rm -rf "$DEST/Pegon Indonesia.bundle"
cp -R "Pegon Indonesia.bundle" "$DEST/"
echo "Terpasang di: $DEST"
echo "Langkah berikutnya: LOG OUT lalu login lagi, kemudian"
echo "Pengaturan Sistem > Papan Ketik > Sumber Masukan > Edit > + > Arab > Pegon Indonesia"
