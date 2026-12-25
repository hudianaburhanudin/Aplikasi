#!/bin/bash
# Kumpulkan semua hasil build ke satu folder lokal: remolife/../hasil  (jalankan di Mac).
#   ./kumpulkan.sh          rakit DMG, lalu ambil hasil Windows/Linux/Android/iPhone dari GitHub
set -uo pipefail
cd "$(dirname "$0")"
OUT="$(cd .. && pwd)/hasil"
BRANCH=$(git rev-parse --abbrev-ref HEAD)
mkdir -p "$OUT"
git pull --ff-only || echo "Lewati pembaruan kode (git pull gagal)."

if [ "$(uname)" = Darwin ]; then
  python3 -m venv .venv-build && source .venv-build/bin/activate && ./build_mac.sh && cp dist/RemoLife.dmg "$OUT/"
fi

if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  for flow in remolife-desktop.yml remolife-android.yml remolife-ios.yml; do
    id=$(gh run list --workflow "$flow" --branch "$BRANCH" --status success --limit 1 --json databaseId --jq '.[0].databaseId')
    [ -n "$id" ] || { echo "Belum ada build yang berhasil: $flow"; continue; }
    tmp=$(mktemp -d)
    gh run download "$id" --dir "$tmp" && find "$tmp" -type f -exec cp {} "$OUT/" \;
  done
else
  echo "Untuk Windows/Linux/Android/iPhone: pasang GitHub CLI (brew install gh), lalu 'gh auth login', dan ulangi."
fi
echo "Hasil ada di $OUT:"
ls -lh "$OUT"
