#!/bin/bash
# Bangun "Tetap On.app" dan "Tetap-On.dmg". Jalankan di macOS (perlu Xcode Command Line Tools).
set -euo pipefail
cd "$(dirname "$0")"
APP="build/Tetap On.app"
rm -rf build && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
swiftc -O app/main.swift -o "$APP/Contents/MacOS/TetapOn"
# Ikon: 1024px -> .icns
IS=build/AppIcon.iconset; mkdir -p "$IS"
for s in 16 32 128 256 512; do
  sips -z $s $s icon/icon-1024.png --out "$IS/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) icon/icon-1024.png --out "$IS/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$IS" -o "$APP/Contents/Resources/AppIcon.icns"
cat > "$APP/Contents/Info.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Tetap On</string>
<key>CFBundleIdentifier</key><string>id.tetapon.app</string>
<key>CFBundleExecutable</key><string>TetapOn</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSMinimumSystemVersion</key><string>11.0</string>
<key>LSUIElement</key><true/>
</dict></plist>
PL
codesign --force --deep --sign - "$APP"
mkdir -p build/dmg && cp -R "$APP" build/dmg/ && ln -s /Applications build/dmg/Applications
hdiutil create -volname "Tetap On" -srcfolder build/dmg -ov -format UDZO build/Tetap-On.dmg
echo "Selesai: tetap-on/build/Tetap-On.dmg"
