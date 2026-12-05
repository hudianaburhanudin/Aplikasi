#!/bin/bash
# Pemasang sekali jalan untuk macOS: Homebrew -> yt-dlp + ffmpeg -> aplikasi di /Applications
set -euo pipefail
cd "$(dirname "$0")"
[ "$(uname)" = "Darwin" ] || { echo "Skrip ini untuk macOS."; exit 1; }

if ! command -v brew >/dev/null 2>&1; then
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$($b shellenv)"; done
fi
if ! command -v brew >/dev/null 2>&1; then
  echo "Homebrew belum ada. Memasang Homebrew (butuh password Mac Anda)…"
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$($b shellenv)"; done
fi

echo "Memasang yt-dlp, ffmpeg, python…"
brew install yt-dlp ffmpeg python

./build_app.sh --install
echo
echo "Selesai! Buka 'YouTube Downloader' dari Launchpad / folder Applications."
open "/Applications/YouTube Downloader.app"
