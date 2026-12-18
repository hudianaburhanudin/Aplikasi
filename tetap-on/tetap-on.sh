#!/bin/bash
# Tetap On — MacBook tetap menyala walau layar (lid) ditutup.
# Pakai: ./tetap-on.sh on | off | status | timer <menit>
# Memakai `pmset disablesleep` (perlu sudo). Selalu matikan lagi setelah selesai.

set -u
cmd="${1:-status}"

status() {
  local v
  v=$(pmset -g | awk '/SleepDisabled/{print $2}')
  if [ "${v:-0}" = "1" ]; then
    echo "AKTIF: MacBook tidak akan tidur walau layar ditutup."
  else
    echo "MATI: MacBook tidur normal saat layar ditutup."
  fi
}

case "$cmd" in
  on)
    sudo pmset -a disablesleep 1 && status
    echo "Peringatan: jangan simpan MacBook di tas saat aktif (panas, baterai habis)."
    ;;
  off)
    sudo pmset -a disablesleep 0 && status
    ;;
  timer)
    mins="${2:-60}"
    sudo pmset -a disablesleep 1 && status
    echo "Otomatis mati dalam $mins menit. Biarkan terminal ini terbuka (Ctrl+C untuk berhenti)."
    trap 'sudo pmset -a disablesleep 0; echo; status; exit 0' INT TERM
    sleep $((mins * 60))
    sudo pmset -a disablesleep 0
    status
    ;;
  status)
    status
    ;;
  *)
    echo "Pakai: $0 on | off | status | timer <menit>"
    exit 1
    ;;
esac
