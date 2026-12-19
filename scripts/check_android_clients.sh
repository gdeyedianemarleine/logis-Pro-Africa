#!/usr/bin/env bash
# Run only on a disposable Linux CI runner. The application under test is the debug build.
set -euo pipefail
cd "$(dirname "$0")/../mobile/android"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
logs="$(mktemp -d)"
image="system-images;android-35;google_apis;x86_64"
phase="compilation des tests"
report() {
  local rc=$?
  trap - EXIT
  if ((rc!=0)); then
    echo "::error::Android 15 – $phase – espace disponible $(df -h . | tail -1 | awk '{print $4}')"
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
printf 'avd.ini.encoding=UTF-8\npath=%s/logis.avd\ntarget=android-35\n' "$ANDROID_AVD_HOME" > "$ANDROID_AVD_HOME/logis.ini"
emulator -list-avds | grep -x logis
sudo setfacl -m "u:$(id -un):rw" /dev/kvm
phase="démarrage de la machine virtuelle"
adb start-server
emulator -accel-check
emulator -avd logis -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot -gpu software -memory 2048 -cores 2 -camera-back none -camera-front none > "$logs/emulator.log" 2>&1 &
emu_pid=$!
export ANDROID_SERIAL=emulator-5554
for attempt in {1..90}; do
  kill -0 "$emu_pid"
  if adb shell getprop sys.boot_completed 2>/dev/null | grep -q 1; then break; fi
  sleep 4
done
adb shell getprop sys.boot_completed | grep -q 1
phase="installation de la version de test"
adb shell input keyevent 82
adb install -r -t ../../dist/android/logis-pro-africa-debug.apk
adb install -r -t app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
phase="contrôle recto verso et visa dans la WebView"
adb shell am instrument -w com.logisproafrica.app.test.test/androidx.test.runner.AndroidJUnitRunner | tee "$logs/test.log"
grep -Eq "OK \([1-9][0-9]* tests?\)" "$logs/test.log"
