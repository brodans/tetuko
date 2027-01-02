#!/usr/bin/env bash
# Menjalankan AppImage hasil build di layar virtual: jendela harus muncul, dan membukanya
# dua kali tidak boleh menghasilkan dua proses (jadwal presensi bisa berjalan dobel).
set -euo pipefail
app=$1 hasil=$2
export APPIMAGE_EXTRACT_AND_RUN=1 WEBKIT_DISABLE_COMPOSITING_MODE=1

"$app" > "$hasil/app.log" 2>&1 &
for _ in $(seq 30); do
  jendela=$(xdotool search --onlyvisible --name TETUKO 2>/dev/null | head -1 || true)
  [ -n "$jendela" ] && break
  sleep 1
done
[ -n "${jendela:-}" ] || { echo 'Jendela TETUKO tidak muncul'; cat "$hasil/app.log"; exit 1; }
sleep 1 && import -window root "$hasil/1-pembuka.png"
sleep 8 && import -window root "$hasil/2-login.png"

curl -fsS -o /dev/null http://127.0.0.1:14200/api/health || { echo 'Server lokal tidak menjawab'; exit 1; }

timeout 25 "$app" >> "$hasil/app.log" 2>&1 || true
sleep 2
jumlah=$(pgrep -xc tetuko || true)
echo "Proses tetuko: $jumlah"
[ "$jumlah" = 1 ] || { echo 'Seharusnya hanya satu proses'; exit 1; }
pkill -x tetuko || true
