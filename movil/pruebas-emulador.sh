#!/usr/bin/env bash
# Prueba la llamada en un emulador limpio. Uso: pruebas-emulador.sh <versión de API> <carpeta con los dos .apk>
set -euo pipefail
api=$1
apks=$2
sdk=${ANDROID_HOME:?Falta el SDK de Android}
bin=$sdk/cmdline-tools/latest/bin
imagen="system-images;android-$api;google_apis;x86_64"
paquete=mx.condomia.app.prueba
export PATH="$sdk/platform-tools:$sdk/emulator:$bin:$PATH"
mkdir -p resultados

yes | sdkmanager --licenses >/dev/null || true
sdkmanager --install emulator platform-tools "$imagen" >/dev/null
echo no | avdmanager create avd --force --name caseta --package "$imagen" --device pixel_6 >/dev/null
emulator -avd caseta -no-window -no-snapshot -no-boot-anim -gpu swiftshader_indirect -camera-back none -camera-front none >resultados/emulador.txt 2>&1 &
trap 'adb emu kill >/dev/null 2>&1 || true' EXIT
timeout 300 bash -c 'adb wait-for-device; until [ "$(adb shell getprop sys.boot_completed | tr -d "\r")" = 1 ]; do sleep 2; done'
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb shell svc power stayon false

adb install -r -g "$(find "$apks" -name app-debug.apk)"
adb install -r "$(find "$apks" -name app-debug-androidTest.apk)"
fotos=/sdcard/Android/media/$paquete/fotos
adb shell mkdir -p "$fotos"
adb logcat -c
timeout 420 adb shell am instrument -w -r -e additionalTestOutputDir "$fotos" "$paquete.test/androidx.test.runner.AndroidJUnitRunner" | tee resultados/pruebas.txt || echo "Las pruebas no terminaron a tiempo"
adb logcat -d >resultados/registro.txt || true
adb pull "$fotos" resultados/ || true
adb logcat -d -s Pantalla:I | cut -c 32- || true
grep -E '^OK \(' resultados/pruebas.txt
