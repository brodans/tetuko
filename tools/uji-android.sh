#!/usr/bin/env bash
# Uji APK di emulator: splash, halaman login, tombol Back, dan kembali ke aplikasi.
set -euo pipefail
apk=$1 hasil=$2 paket=id.tetuko.app
mkdir -p "$hasil"
foto() { adb exec-out screencap -p > "$hasil/$1.png"; }
isi() { adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1 && adb shell cat /sdcard/u.xml; }
gagal() { echo "GAGAL: $1"; foto gagal; exit 1; }
tunggu() {
  for _ in $(seq 30); do isi | grep -q "$1" && return 0; sleep 2; done
  gagal "teks \"$1\" tidak muncul"
}

adb install -r "$apk"
adb logcat -c
# Log ditulis terus, supaya tetap ada walaupun emulatornya mati di tengah uji.
rekam() { adb logcat >> "$hasil/logcat.txt" 2> /dev/null & }
rekam
# Emulator yang baru menyala masih sibuk berat. Aplikasi apa pun yang dibuka saat itu dianggap tidak
# merespons lalu dimatikan Android, jadi tunggu bebannya turun dulu (paling lama 90 detik).
for _ in $(seq 30); do
  beban=$(adb shell cat /proc/loadavg | cut -d. -f1)
  echo "beban emulator: $beban"
  [ "$beban" -lt 3 ] && break
  sleep 3
done
buka() { adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $paket/.MainActivity; }
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $paket/.MainActivity
for n in 1 2 3; do sleep 1; foto 1-splash-$n; done
tunggu 'Masuk ke TETUKO'
sleep 1; foto 3-login
adb shell cmd uimode night yes; sleep 2; foto 4-login-gelap
adb shell cmd uimode night no; sleep 2
adb shell input keyevent KEYCODE_BACK; sleep 2
adb shell dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity' | grep -q $paket && gagal 'Back tidak menurunkan aplikasi ke latar'
[ -n "$(adb shell pidof $paket)" ] || gagal 'Aplikasi mati setelah Back'
buka; sleep 2
tunggu 'Masuk ke TETUKO'
adb shell input keyevent KEYCODE_HOME; sleep 2
adb shell input swipe 500 1500 500 200; sleep 2; foto 5-daftar-aplikasi

# Notifikasi: nyalakan otomatisasi, pasang ulang aplikasi, lalu layanan harus hidup sendiri dengan logo TETUKO.
adb shell pm grant $paket android.permission.POST_NOTIFICATIONS
adb root > /dev/null; adb wait-for-device; sleep 2; rekam
pref=/data/data/$paket/shared_prefs
adb shell "mkdir -p $pref && echo '<map><boolean name=\"scheduler_aktif\" value=\"true\" /></map>' > $pref/tetuko_automasi.xml && chown -R \$(stat -c %u:%g /data/data/$paket) $pref && restorecon -R $pref"
# Bukan force-stop: Android sengaja menahan semua siaran ke aplikasi yang dihentikan paksa.
adb install -r "$apk"
for _ in $(seq 15); do adb shell dumpsys notification --noredact | grep -q 'Otomatisasi aktif kembali' && break; sleep 2; done
adb shell dumpsys notification --noredact > "$hasil/notifikasi.txt"
grep -q 'Otomatisasi aktif kembali' "$hasil/notifikasi.txt" || gagal 'Notifikasi otomatisasi tidak muncul'
# Aplikasinya belum dibuka sejak dipasang ulang, jadi mesin preset harus hidup dari layanannya sendiri.
for _ in $(seq 10); do grep -q 'Mesin preset berjalan di layanan latar' "$hasil/logcat.txt" && break; sleep 2; done
grep -q 'Mesin preset berjalan di layanan latar' "$hasil/logcat.txt" || gagal 'Mesin preset tidak jalan di layanan latar'
adb shell dumpsys alarm | grep -q JAGA_AUTOMATION || gagal 'Alarm penjaga otomatisasi tidak terpasang'
# Ponsel sering membunuh aplikasi latar. Mesin harus hidup lagi sendiri tanpa aplikasinya dibuka.
adb shell "kill -9 \$(pidof $paket)"
# Dihitung per proses, karena rekaman log bisa memuat baris yang sama dua kali.
jumlah_hidup() { awk '/Mesin preset berjalan di layanan latar/ { print $3 }' "$hasil/logcat.txt" | sort -u | wc -l; }
for _ in $(seq 30); do [ "$(jumlah_hidup)" -ge 2 ] && break; sleep 2; done
[ "$(jumlah_hidup)" -ge 2 ] || gagal 'Mesin preset tidak hidup lagi setelah prosesnya dibunuh'
grep -q 'Mesin preset berhenti' "$hasil/logcat.txt" && gagal 'Mesin preset berhenti karena kesalahan'
adb shell cmd statusbar expand-notifications; sleep 3; foto 6-notifikasi
adb shell cmd statusbar collapse

sleep 1
# Hanya proses TETUKO: uiautomator milik alat uji kadang jatuh sendiri.
grep -E "AndroidRuntime: Process: $paket|Fatal signal.*(tetuko|TETUKO)" -A 20 "$hasil/logcat.txt" && gagal 'Aplikasi crash'
echo 'Uji Android lulus'
