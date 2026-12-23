#!/bin/bash
# Rakit Kendali.app dan Kendali.dmg (jalankan di macOS, dari folder kendali).
set -euo pipefail
python3 -m pip install -r requirements.txt rumps pyinstaller
rm -rf build dist Kendali.spec
pyinstaller --noconfirm --windowed --name Kendali --icon web/icon.png \
  --osx-bundle-identifier id.kendali.app --add-data "web:web" \
  --collect-submodules pynput --collect-submodules mss app_mac.py
PLIST=dist/Kendali.app/Contents/Info.plist
plutil -insert LSUIElement -bool true "$PLIST"
plutil -insert NSLocalNetworkUsageDescription -string "Kendali menerima sambungan dari ponsel Anda." "$PLIST"
codesign --force --deep --sign - dist/Kendali.app   # Info.plist berubah, tanda tangani ulang
mkdir dist/dmg
cp -R dist/Kendali.app dist/dmg/
ln -s /Applications dist/dmg/Applications
hdiutil create -volname Kendali -srcfolder dist/dmg -ov -format UDZO dist/Kendali.dmg
