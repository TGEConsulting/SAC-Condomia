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
export ANDROID_AVD_HOME=$HOME/.android/avd # sin esto, avdmanager y emulator pueden usar carpetas distintas
mkdir -p resultados "$ANDROID_AVD_HOME"

yes | sdkmanager --licenses >/dev/null || true
sdkmanager --install emulator platform-tools "$imagen" >/dev/null
echo no | avdmanager create avd --force --name caseta --package "$imagen" --device pixel_6 >/dev/null
emulator -avd caseta -no-window -no-snapshot -no-boot-anim -gpu swiftshader_indirect -camera-back none -camera-front none >resultados/emulador.txt 2>&1 &
trap 'adb emu kill >/dev/null 2>&1 || true' EXIT
emulador=$!
for _ in $(seq 150); do
  [ "$(timeout 5 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && encendio=1 && break
  kill -0 "$emulador" 2>/dev/null || break
  sleep 2
done
if [ -z "${encendio:-}" ]; then
  echo "El emulador no encendió:"
  tail -40 resultados/emulador.txt
  exit 1
fi
# Recién encendido, Android todavía no tiene su tono de llamada y no sonaría nada.
for _ in $(seq 60); do
  tono=$(adb shell settings get system ringtone | tr -d '\r')
  [ -n "$tono" ] && [ "$tono" != null ] && break
  sleep 2
done
echo "Tono del celular: $tono"
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb shell svc power stayon false

adb install -r -g "$(find "$apks" -name app-debug.apk)"
adb install -r "$(find "$apks" -name app-debug-androidTest.apk)"
fotos=/sdcard/Android/media/$paquete/fotos
adb shell mkdir -p "$fotos"
adb logcat -c
if [ "$api" -lt 31 ]; then
  # En este emulador, el primer sonido de cualquier aviso tarda más de un minuto en arrancar. Se le da ese minuto con un
  # aviso del propio sistema, sin nada de Condomia, y se espera a que de verdad suene.
  for i in $(seq 90); do
    [ $((i % 10)) = 1 ] && adb shell cmd notification post -t Control "control$i" prueba >/dev/null
    adb shell dumpsys audio | grep -E 'state:started' && echo "El sistema ya suena (vuelta $i)" && break
    sleep 1
  done
  adb shell dumpsys audio | grep -iE 'piid|state:' | tail -8 || true
fi
timeout 420 adb shell am instrument -w -r -e additionalTestOutputDir "$fotos" "$paquete.test/androidx.test.runner.AndroidJUnitRunner" | tee resultados/pruebas.txt || echo "Las pruebas no terminaron a tiempo"
adb logcat -d >resultados/registro.txt || true
adb pull "$fotos" resultados/ || true
adb logcat -d -s Pantalla:I | cut -c 32- || true
adb logcat -d -s Caseta TestRunner:I NotificationService RingtonePlayer Ringtone:W MediaPlayer:W MediaPlayerNative:W | cut -c 1-220 | tail -120 || true
grep -E '^OK \(' resultados/pruebas.txt
