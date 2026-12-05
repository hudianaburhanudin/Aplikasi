#!/bin/bash
# Membangun "Suara Pegon.app" dan "SuaraPegon.dmg". Harus dijalankan di macOS (butuh swiftc, hdiutil, iconutil).
set -euo pipefail
cd "$(dirname "$0")"
OUT="$PWD/build"; APP="$OUT/Suara Pegon.app"
rm -rf "$OUT"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/web"

# 1. kompilasi universal (Apple Silicon + Intel)
swiftc -O -target arm64-apple-macos11.0  main.swift -o "$OUT/bin-arm64"
swiftc -O -target x86_64-apple-macos11.0 main.swift -o "$OUT/bin-x86_64"
lipo -create "$OUT/bin-arm64" "$OUT/bin-x86_64" -output "$APP/Contents/MacOS/SuaraPegon"

# 2. info, web, ikon
cp Info.plist "$APP/Contents/Info.plist"
cp ../index.html ../pegon.js "$APP/Contents/Resources/web/"
cp -R ../fonts "$APP/Contents/Resources/web/fonts"
ICONSET="$OUT/AppIcon.iconset"; mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s icon-1024.png --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) icon-1024.png --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"

# 3. tanda tangan ad-hoc (tanpa Apple Developer ID)
codesign --force --deep --sign - "$APP"

# 4. DMG
STAGE="$OUT/dmg"; mkdir -p "$STAGE"
cp -R "$APP" "$STAGE/"; ln -s /Applications "$STAGE/Applications"
hdiutil create -volname "Suara Pegon" -srcfolder "$STAGE" -ov -format UDZO "$OUT/SuaraPegon.dmg"
echo "Selesai: $OUT/SuaraPegon.dmg"
