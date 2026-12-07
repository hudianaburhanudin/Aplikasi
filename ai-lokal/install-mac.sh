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

say "Mengambil aplikasi ke $DIR"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch origin "$BRANCH" && git -C "$DIR" checkout "$BRANCH" && git -C "$DIR" pull --ff-only origin "$BRANCH"
else
  git clone -b "$BRANCH" "$REPO" "$DIR"
fi

say "Selesai. Membuka Open Mind di http://127.0.0.1:3000 (tekan Ctrl+C di sini untuk menghentikan)"
(sleep 2 && open "http://127.0.0.1:3000") &
cd "$DIR/ai-lokal" && exec node server.js
