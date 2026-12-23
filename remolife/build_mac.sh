#!/bin/bash
# Rakit RemoLife.app dan RemoLife.dmg (jalankan di macOS, dari folder remolife).
set -euo pipefail
python3 -m pip install -r requirements.txt rumps pyinstaller
rm -rf build dist RemoLife.spec
mkdir -p bin
curl -fsSL https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-arm64.tgz | tar -xz -C bin
pyinstaller --noconfirm --windowed --name RemoLife --icon icon-mac.png \
  --osx-bundle-identifier id.remolife.app --add-data "web:web" --add-binary "bin/cloudflared:bin" \
  --collect-submodules pynput --collect-submodules mss app_mac.py
PLIST=dist/RemoLife.app/Contents/Info.plist
plutil -insert LSUIElement -bool true "$PLIST"
plutil -insert NSLocalNetworkUsageDescription -string "RemoLife menerima sambungan dari ponsel Anda." "$PLIST"
codesign --force --deep --sign - dist/RemoLife.app   # Info.plist berubah, tanda tangani ulang
mkdir dist/dmg
cp -R dist/RemoLife.app dist/dmg/
ln -s /Applications dist/dmg/Applications
hdiutil create -volname RemoLife -srcfolder dist/dmg -ov -format UDZO dist/RemoLife.dmg
