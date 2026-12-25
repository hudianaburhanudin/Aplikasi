#!/bin/bash
# Rakit paket .deb untuk Ubuntu/Debian (jalankan di Linux dari folder remolife).
# Butuh: pip install -r requirements.txt pyinstaller ; sudo apt install python3-tk xvfb
set -euo pipefail
VERSION=1.1.0
mkdir -p bin
[ -x bin/cloudflared ] || { curl -fsSL -o bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64; chmod +x bin/cloudflared; }
# xvfb-run: tanpa layar, PyInstaller tidak membawa bagian pynput untuk X11
xvfb-run -a pyinstaller --noconfirm --onefile --name RemoLife --add-binary "bin/cloudflared:bin" \
  --add-data "web:web" --collect-submodules pynput --collect-submodules mss app_desktop.py
pkg=$(mktemp -d)
chmod 755 "$pkg"
install -Dm755 dist/RemoLife "$pkg/opt/remolife/RemoLife"
install -Dm644 web/icon.png "$pkg/usr/share/icons/hicolor/512x512/apps/remolife.png"
install -d "$pkg/usr/share/applications" "$pkg/DEBIAN"
cat > "$pkg/usr/share/applications/remolife.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=RemoLife
Comment=Kendalikan komputer dari ponsel
Exec=/opt/remolife/RemoLife
Icon=remolife
Categories=Utility;Network;
DESKTOP
cat > "$pkg/DEBIAN/control" <<CONTROL
Package: remolife
Version: $VERSION
Architecture: amd64
Maintainer: RemoLife
Depends: libc6, libx11-6, libxtst6
Recommends: xclip
Description: Kendalikan komputer dari iPhone, iPad, atau Android
CONTROL
dpkg-deb --root-owner-group --build "$pkg" "dist/remolife_${VERSION}_amd64.deb"
