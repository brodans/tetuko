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
# Emulator CI lambat; dialog "tidak merespons" milik aplikasi lain jangan menutupi layar.
adb shell settings put global hide_error_dialogs 1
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
adb shell am force-stop $paket
adb install -r "$apk"
for _ in $(seq 15); do adb shell dumpsys notification --noredact | grep -q 'Otomatisasi aktif kembali' && break; sleep 2; done
adb shell dumpsys notification --noredact > "$hasil/notifikasi.txt"
grep -q 'Otomatisasi aktif kembali' "$hasil/notifikasi.txt" || gagal 'Notifikasi otomatisasi tidak muncul'
adb shell cmd statusbar expand-notifications; sleep 3; foto 6-notifikasi
adb shell cmd statusbar collapse

sleep 1
grep -E 'FATAL EXCEPTION' -A 20 "$hasil/logcat.txt" && gagal 'Aplikasi crash'
echo 'Uji Android lulus'
