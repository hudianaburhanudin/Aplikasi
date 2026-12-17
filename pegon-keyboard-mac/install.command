#!/bin/bash
# Klik dua kali di Finder, atau jalankan: bash install.command
cd "$(dirname "$0")"
DEST="$HOME/Library/Keyboard Layouts"
mkdir -p "$DEST"
rm -rf "$DEST/Pegon Indonesia.bundle" "$DEST/Pegon Indonesia.keylayout"
# file .keylayout polos: cara paling andal, muncul di grup "Lainnya"/"Others"
cp "Pegon Indonesia.bundle/Contents/Resources/Pegon Indonesia.keylayout" "$DEST/"
cp "Pegon Indonesia.bundle/Contents/Resources/Pegon Indonesia.icns" "$DEST/"
xattr -d com.apple.quarantine "$DEST/Pegon Indonesia.keylayout" 2>/dev/null
echo "Terpasang:"; ls -l "$DEST"
echo
echo "Sekarang LOG OUT lalu login lagi (atau restart)."
echo "Lalu: Pengaturan Sistem > Papan Ketik > Sumber Masukan > Edit > + > cari 'Pegon' (grup Lainnya)."
