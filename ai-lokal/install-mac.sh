#!/usr/bin/env bash
# Pemasang Open Mind untuk macOS: Ollama + Node + model + aplikasi, lalu membuka di browser.
set -euo pipefail
REPO="https://github.com/hudianaburhanudin/aplikasi.git"
BRANCH="claude/dazzling-ramanujan-40cjxr"
DIR="$HOME/ai-lokal-src"

say() { printf "\n\033[1;33m▶ %s\033[0m\n" "$*"; }

if ! command -v brew >/dev/null 2>&1; then
  say "Homebrew belum ada. Pasang dulu dari https://brew.sh lalu jalankan skrip ini lagi."; exit 1
fi

say "Memasang Ollama, Node, dan Git (jika belum ada)"
for pkg in ollama node git; do brew list "$pkg" >/dev/null 2>&1 || brew install "$pkg"; done

say "Menjalankan Ollama"
brew services start ollama >/dev/null 2>&1 || (nohup ollama serve >/dev/null 2>&1 &)
for i in $(seq 1 30); do curl -sf http://127.0.0.1:11434/api/version >/dev/null && break; sleep 1; done

RAM_GB=$(( $(sysctl -n hw.memsize) / 1073741824 ))
if [ "$RAM_GB" -ge 16 ]; then MODEL="qwen3:8b"; else MODEL="qwen3:4b"; fi
say "RAM ${RAM_GB} GB → mengunduh model $MODEL dan nomic-embed-text (bisa beberapa menit)"
ollama pull "$MODEL"
ollama pull nomic-embed-text
say "Mengunduh bge-m3 (pencarian makna multibahasa, termasuk Arab, untuk menu Perpustakaan; opsional)"
ollama pull bge-m3 || echo "  (dilewati; Perpustakaan tetap jalan dengan pencarian kata kunci)"

say "Mengambil aplikasi ke $DIR"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch origin "$BRANCH" && git -C "$DIR" checkout -B "$BRANCH" "origin/$BRANCH" && git -C "$DIR" reset --hard "origin/$BRANCH"
else
  git clone -b "$BRANCH" "$REPO" "$DIR"
fi

PORT=3000
LABEL="com.openmind.server"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/open-mind.log"
NODE_BIN="$(command -v node)"

say "Menghentikan Open Mind lama bila ada"
launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || true
for pid in $(lsof -ti tcp:$PORT -sTCP:LISTEN 2>/dev/null || true); do
  if ps -p "$pid" -o command= | grep -q "server.js"; then kill "$pid" 2>/dev/null || true; sleep 1; fi
done
while lsof -ti tcp:$PORT -sTCP:LISTEN >/dev/null 2>&1; do PORT=$((PORT+1)); done

say "Memasang layanan latar belakang (jalan otomatis saat login, tanpa Terminal)"
mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cat > "$PLIST" <<PLISTEND
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$NODE_BIN</string><string>server.js</string></array>
  <key>WorkingDirectory</key><string>$DIR/ai-lokal</string>
  <key>EnvironmentVariables</key><dict><key>PORT</key><string>$PORT</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict></plist>
PLISTEND
launchctl bootstrap "gui/$(id -u)" "$PLIST"

say "Membuat ikon aplikasi: ~/Applications/Open Mind.app"
APP="$HOME/Applications/Open Mind.app"
rm -rf "$APP"; mkdir -p "$APP/Contents/MacOS"
cat > "$APP/Contents/Info.plist" <<INFOEND
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Open Mind</string>
  <key>CFBundleExecutable</key><string>open-mind</string>
  <key>CFBundleIdentifier</key><string>com.openmind.launcher</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
</dict></plist>
INFOEND
cat > "$APP/Contents/MacOS/open-mind" <<LAUNCHEND
#!/bin/bash
# Pastikan Ollama dan server Open Mind hidup, lalu buka di browser.
(curl -sf http://127.0.0.1:11434/api/version >/dev/null || brew services start ollama >/dev/null 2>&1 || open -a Ollama) &
launchctl print "gui/\$(id -u)/$LABEL" >/dev/null 2>&1 || launchctl bootstrap "gui/\$(id -u)" "$PLIST"
for i in \$(seq 1 20); do curl -sf http://127.0.0.1:$PORT/version >/dev/null && break; sleep 0.5; done
open "http://127.0.0.1:$PORT"
LAUNCHEND
chmod +x "$APP/Contents/MacOS/open-mind"

for i in $(seq 1 20); do curl -sf "http://127.0.0.1:$PORT/version" >/dev/null && break; sleep 0.5; done
open "http://127.0.0.1:$PORT"
say "Selesai. Terminal boleh ditutup — Open Mind tetap berjalan di latar belakang."
echo "  • Buka lagi kapan saja: ikon \"Open Mind\" di ~/Applications (tarik ke Dock), atau http://127.0.0.1:$PORT"
echo "  • Log: $LOG"
echo "  • Hentikan: launchctl bootout gui/\$(id -u)/$LABEL"
