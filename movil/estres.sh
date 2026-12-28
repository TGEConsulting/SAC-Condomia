#!/usr/bin/env bash
# TEMPORAL: repite las tres pruebas que fallan a veces. Uso: diagnostico.sh <api> <apks> <cual>
set -uo pipefail
api=$1; apks=$2; cual=$3
sdk=$ANDROID_HOME; bin=$sdk/cmdline-tools/latest/bin; imagen="system-images;android-$api;google_apis;x86_64"; paquete=mx.condomia.app.prueba
export PATH="$sdk/platform-tools:$sdk/emulator:$bin:$PATH" ANDROID_AVD_HOME=$HOME/.android/avd
mkdir -p "$ANDROID_AVD_HOME"
yes | sdkmanager --licenses >/dev/null
sdkmanager --install emulator platform-tools "$imagen" >/dev/null
echo no | avdmanager create avd --force --name caseta --package "$imagen" --device pixel_6 >/dev/null
emulator -avd caseta -no-window -no-snapshot -no-boot-anim -gpu swiftshader_indirect -camera-back none -camera-front none >/tmp/emu.txt 2>&1 &
for _ in $(seq 150); do [ "$(timeout 5 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 2; done
for _ in $(seq 60); do t=$(adb shell settings get system ringtone | tr -d '\r'); [ -n "$t" ] && [ "$t" != null ] && break; sleep 2; done
for a in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $a 0; done
adb shell svc power stayon false
adb install -r -g "$(find "$apks" -name app-debug.apk)"; adb install -r "$(find "$apks" -name app-debug-androidTest.apk)"
adb reverse tcp:7880 tcp:7880
fin=$((SECONDS + 1200))
while [ $SECONDS -lt $fin ]; do
  adb logcat -c
  timeout 400 adb shell am instrument -w -e class mx.condomia.app.caseta.EstresVozTest -e metricas "$cual" -e segundos 240 "$paquete.test/androidx.test.runner.AndroidJUnitRunner" | grep -E '^OK|Error|Exception|crashed' | head -5
  adb logcat -d -s Caseta:W | grep -o 'ESTRES.*' | tail -20
done
adb emu kill
