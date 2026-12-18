#!/bin/bash
# Klik dua kali file ini di Finder untuk menjalankan server.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js belum terpasang. Pasang dari https://nodejs.org (pilih LTS), lalu klik file ini lagi."
  read -n 1 -s -r -p "Tekan tombol apa saja untuk menutup..."
  exit 1
fi
node server.js
