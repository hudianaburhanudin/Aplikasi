#!/bin/bash
# Pasang "Tetap On" ke /Applications dari terminal. Jalankan di Mac.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(uname)" = "Darwin" ] || { echo "Skrip ini hanya untuk macOS."; exit 1; }
if ! command -v swiftc >/dev/null; then
  echo "Memasang Xcode Command Line Tools dulu (ikuti jendela yang muncul), lalu jalankan ulang."
  xcode-select --install || true
  exit 1
fi
pkill -x TetapOn 2>/dev/null || true
./build-dmg.sh
rm -rf "/Applications/Tetap On.app"
cp -R "build/Tetap On.app" /Applications/
xattr -dr com.apple.quarantine "/Applications/Tetap On.app" 2>/dev/null || true
open "/Applications/Tetap On.app"
echo "Terpasang. Cari ikon laptop di menu bar."
