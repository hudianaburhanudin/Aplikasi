#!/bin/bash
# Membangun "YouTube Downloader.app" (dan opsional .dmg) di macOS.
#   ./build_app.sh            -> dist/YouTube Downloader.app
#   ./build_app.sh --install  -> juga menyalin ke /Applications
#   ./build_app.sh --dmg      -> juga membuat dist/YouTube-Downloader.dmg
set -euo pipefail
cd "$(dirname "$0")"
NAME="YouTube Downloader"
APP="dist/$NAME.app"
mkdir -p dist; rm -rf "$APP"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

cp server.py formats.py index.html "$APP/Contents/Resources/"

# Opsional: sertakan yt-dlp/ffmpeg/ffprobe (BUNDLE_DIR) agar DMG berdiri sendiri tanpa Homebrew.
if [ -n "${BUNDLE_DIR:-}" ]; then
  mkdir -p "$APP/Contents/Resources/bin"
  cp "$BUNDLE_DIR"/yt-dlp "$BUNDLE_DIR"/ffmpeg "$BUNDLE_DIR"/ffprobe "$APP/Contents/Resources/bin/"
  chmod +x "$APP/Contents/Resources/bin/"*
  codesign --force -s - "$APP/Contents/Resources/bin/"* 2>/dev/null || true
fi

cat > "$APP/Contents/MacOS/launcher" <<'LAUNCH'
#!/bin/bash
DIR="$(cd "$(dirname "$0")/../Resources" && pwd)"
export PATH="$DIR/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
for PY in /opt/homebrew/bin/python3 /usr/local/bin/python3 /usr/bin/python3; do
  [ -x "$PY" ] && exec "$PY" "$DIR/server.py" --open
done
osascript -e 'display alert "Python 3 tidak ditemukan" message "Jalankan di Terminal: brew install python"'
LAUNCH
chmod +x "$APP/Contents/MacOS/launcher"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>$NAME</string>
  <key>CFBundleDisplayName</key><string>$NAME</string>
  <key>CFBundleIdentifier</key><string>local.ytdl.downloader</string>
  <key>CFBundleExecutable</key><string>launcher</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST

# Ikon
TMP="$(mktemp -d)"
python3 make_icon.py "$TMP/icon.png"
mkdir "$TMP/AppIcon.iconset"
for s in 16 32 64 128 256 512; do
  sips -z $s $s "$TMP/icon.png" --out "$TMP/AppIcon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$TMP/icon.png" --out "$TMP/AppIcon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$TMP/AppIcon.iconset" -o "$APP/Contents/Resources/AppIcon.icns"
rm -rf "$TMP"
codesign --force --deep -s - "$APP" 2>/dev/null || true
echo "✔ Dibuat: $APP"

if [[ " $* " == *" --dmg "* ]]; then
  STAGE="$(mktemp -d)"; cp -R "$APP" "$STAGE/"; ln -s /Applications "$STAGE/Applications"
  hdiutil create -volname "$NAME" -srcfolder "$STAGE" -ov -format UDZO "dist/${DMG_NAME:-YouTube-Downloader}.dmg" >/dev/null
  rm -rf "$STAGE"; echo "✔ Dibuat: dist/${DMG_NAME:-YouTube-Downloader}.dmg"
fi
if [[ " $* " == *" --install "* ]]; then
  rm -rf "/Applications/$NAME.app"; cp -R "$APP" /Applications/
  xattr -dr com.apple.quarantine "/Applications/$NAME.app" 2>/dev/null || true
  echo "✔ Terpasang di /Applications/$NAME.app"
fi
