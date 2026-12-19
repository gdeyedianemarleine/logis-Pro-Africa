#!/usr/bin/env bash
# Run only on a disposable Linux CI runner. The application under test is the debug build.
set -euo pipefail
cd "$(dirname "$0")/../mobile/android"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
logs="$(mktemp -d)"
api="${ANDROID_TEST_API:-35}"
case "$api" in
  29|35) ;;
  *) echo "::error::API attendue 29 ou 35"; exit 2 ;;
esac
image="system-images;android-$api;google_apis;x86_64"
results="$PWD/../../dist/reports/api-$api"
mkdir -p "$results"
phase="compilation des tests"
report() {
  local rc=$?
  trap - EXIT
  if ((rc!=0)); then
    echo "::error::Android API $api – $phase – espace disponible $(df -h . | tail -1 | awk '{print $4}')"
    for log in "$logs"/*.log; do
      if [[ -f "$log" ]]; then
        grep -iE 'error|fatal|warning|failed|panic|exception|failure|expected|could not|assertion' "$log" | tail -6 | cut -c1-280 | sed 's/^/::error::/' || true
        tail -3 "$log" | cut -c1-280 | sed 's/^/::warning::/' || true
      fi
    done
  fi
  if [[ -n "${emu_pid:-}" ]]; then adb -s emulator-5554 emu kill || true; fi
  exit "$rc"
}
trap report EXIT
./gradlew -PdirectApk :app:assembleDebugAndroidTest 2>&1 | tee "$logs/build.log"
phase="installation du système"
sdkmanager "emulator" "$image"
# Les versions récentes d’avdmanager et de l’émulateur utilisent des répertoires par défaut différents.
export ANDROID_AVD_HOME="$logs/avd"
mkdir -p "$ANDROID_AVD_HOME"
echo no | avdmanager create avd -n logis -k "$image" -p "$ANDROID_AVD_HOME/logis.avd" -d pixel_5
test -s "$ANDROID_AVD_HOME/logis.avd/config.ini"
printf 'avd.ini.encoding=UTF-8\npath=%s/logis.avd\ntarget=android-%s\n' "$ANDROID_AVD_HOME" "$api" > "$ANDROID_AVD_HOME/logis.ini"
emulator -list-avds | grep -x logis
sudo setfacl -m "u:$(id -un):rw" /dev/kvm
phase="démarrage de la machine virtuelle"
adb start-server
emulator -accel-check
emulator -no-metrics -avd logis -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot -gpu software -memory 2048 -cores 2 -camera-back none -camera-front none > "$logs/emulator.log" 2>&1 &
emu_pid=$!
export ANDROID_SERIAL=emulator-5554
for attempt in {1..90}; do
  kill -0 "$emu_pid"
  if adb shell getprop sys.boot_completed 2>/dev/null | grep -q 1; then break; fi
  sleep 4
done
adb shell getprop sys.boot_completed | grep -q 1
phase="installation de la version de test"
actual="$(adb shell getprop ro.build.version.sdk | tr -d '\r')"
test "$actual" = "$api"
adb shell getprop ro.build.fingerprint | tee "$results/fingerprint.txt"
adb shell dumpsys webviewupdate > "$results/webview.txt"
adb shell input keyevent 82
# Le test ne doit jamais écrire sur le serveur configuré dans la WebView.
adb shell svc wifi disable
adb shell svc data disable
sha256sum ../../dist/android/logis-pro-africa-debug.apk > "$results/apk.sha256"
adb install -r -t ../../dist/android/logis-pro-africa-debug.apk
adb install -r -t app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
phase="lancement du client de test"
app=com.logisproafrica.app.test
adb logcat -c
adb shell am start -W -n "$app/com.logisproafrica.app.MainActivity" | tee "$results/start.txt"
grep -q '^Status: ok' "$results/start.txt"
phase="affichage hors ligne du terminal Android"
# Le processus peut rester actif sur un écran vide si la WebView ne lit pas le JavaScript.
ready=false
for attempt in {1..10}; do
  if timeout 30 adb shell uiautomator dump /sdcard/logis-launch.xml >/dev/null &&
     adb exec-out cat /sdcard/logis-launch.xml > "$results/launch.xml" &&
     grep -Fq "package=\"$app\"" "$results/launch.xml" &&
     grep -Fq 'Scanner le QR du PC' "$results/launch.xml" &&
     ! grep -Fq 'text="Chargement…"' "$results/launch.xml"; then
    ready=true
    break
  fi
  sleep 2
done
adb exec-out screencap -p > "$results/launch.png"
adb logcat -d -b crash > "$results/crash.log"
if grep -Fq "Process: $app," "$results/crash.log"; then
  echo "::error::Arrêt du client au lancement"
  exit 1
fi
adb shell pidof "$app"
if [[ "$ready" != true ]]; then
  echo "::error::La WebView n’affiche pas le bouton Scanner le QR du PC hors ligne"
  exit 1
fi
adb shell am force-stop "$app"
phase="contrôle recto verso et visa dans la WebView"
adb shell am instrument -w com.logisproafrica.app.test.test/androidx.test.runner.AndroidJUnitRunner | tee "$logs/test.log" "$results/instrumentation.log"
grep -Eq "OK \([1-9][0-9]* tests?\)" "$logs/test.log"
