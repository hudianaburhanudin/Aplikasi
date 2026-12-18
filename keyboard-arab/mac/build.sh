#!/bin/bash
# Membangun "Keyboard Arab.app" (butuh macOS + Xcode Command Line Tools).
set -euo pipefail
cd "$(dirname "$0")"
APP="build/Keyboard Arab.app"
rm -rf build && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

swiftc -O -target arm64-apple-macos13.0  -o build/kb-arm64 KeyboardArab.swift
swiftc -O -target x86_64-apple-macos13.0 -o build/kb-x64   KeyboardArab.swift
lipo -create -output "$APP/Contents/MacOS/KeyboardArab" build/kb-arm64 build/kb-x64

cp Info.plist "$APP/Contents/Info.plist"
cp ../index.html ../icon-180.png ../icon-512.png "$APP/Contents/Resources/"

# Ikon aplikasi (.icns) dari icon-512.png
ICONSET=build/AppIcon.iconset; mkdir -p "$ICONSET"
for s in 16 32 64 128 256 512; do sips -z $s $s ../icon-512.png --out "$ICONSET/icon_${s}x${s}.png" >/dev/null; done
cp "$ICONSET/icon_32x32.png"   "$ICONSET/icon_16x16@2x.png"
cp "$ICONSET/icon_64x64.png"   "$ICONSET/icon_32x32@2x.png"
cp "$ICONSET/icon_256x256.png" "$ICONSET/icon_128x128@2x.png"
cp "$ICONSET/icon_512x512.png" "$ICONSET/icon_256x256@2x.png"
cp ../icon-512.png             "$ICONSET/icon_512x512@2x.png"
rm "$ICONSET/icon_64x64.png"
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"

codesign --force --deep -s - "$APP"
ditto -c -k --keepParent "$APP" build/KeyboardArab-Mac.zip
echo "Selesai: mac/build/KeyboardArab-Mac.zip"
