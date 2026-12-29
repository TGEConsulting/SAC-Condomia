#!/usr/bin/env bash
# Prueba la llamada en un emulador limpio. Uso: pruebas-emulador.sh <versión de API> <carpeta con los dos .apk>
set -euo pipefail
api=$1
apks=$2
sdk=${ANDROID_HOME:?Falta el SDK de Android}
bin=$sdk/cmdline-tools/latest/bin
paquete=mx.condomia.app.prueba
export PATH="$sdk/platform-tools:$sdk/emulator:$bin:$PATH"
export ANDROID_AVD_HOME=$HOME/.android/avd # sin esto, avdmanager y emulator pueden usar carpetas distintas
mkdir -p resultados "$ANDROID_AVD_HOME"

# Lo que Android consulta para decidir si un aviso suena.
estado_del_sonido() {
  echo "== Estado del sonido: $1"
  adb shell dumpsys notification | grep -iE 'mDisableNotificationEffects|mCallState|mZenMode|mSoundNotificationKey|mSystemReady|mInCall|disableEffects' | head -12 || true
  adb shell dumpsys statusbar | grep -iE 'mDisabled|disabled|what=|pkg=' | head -12 || true
  adb shell dumpsys audio | grep -iE 'ringer mode:|mode \(|mRingerMode|audio focus|source:|RingtonePlayer|STREAM_RING' -A1 | head -24 || true
  adb shell 'settings get global device_provisioned; settings get secure user_setup_complete; settings get global zen_mode; dumpsys activity services com.android.systemui | grep -c ServiceRecord' || true
}

yes | sdkmanager --licenses >/dev/null || true
# Desde Android 17 la imagen se llama distinto (37.0) y viene con páginas de memoria de 16 KB.
imagen=$(sdkmanager --list 2>/dev/null | grep -oE "system-images;android-$api(\.0)?;google_apis(_ps16k)?;x86_64" | sort -u | head -1 || true)
[ -n "$imagen" ] || { echo "No hay imagen de Android $api"; sdkmanager --list 2>/dev/null | grep -oE "system-images;android-3[6-9][^ ]*" | sort -u; exit 1; }
echo "Imagen: $imagen"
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
sin_tono() { tono=$(adb shell settings get system ringtone | tr -d '\r'); [ -z "$tono" ] || [ "$tono" = null ]; }
for i in $(seq 60); do
  sin_tono || break
  if [ "$i" -ge 30 ]; then
    # Android 11 a veces nunca lo elige. Se le pide que revise sus sonidos y se pone el primero de los suyos.
    adb shell content call --uri content://media --method scan_volume --arg internal >/dev/null 2>&1 || true
    n=$(adb shell "content query --uri content://media/internal/audio/media --projection _id --where 'is_ringtone=1'" 2>/dev/null | grep -oE '_id=[0-9]+' | head -1 | cut -d= -f2 || true)
    [ -z "$n" ] || adb shell settings put system ringtone "content://media/internal/audio/media/$n"
  fi
  sleep 2
done
if sin_tono; then echo "El emulador no tiene tono de llamada: así no se puede probar que suene."; exit 1; fi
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
  # Android 11 arranca por primera vez con los sonidos de avisos apagados hasta que termina el asistente de configuración,
  # que cambia una vez este ajuste de la barra de estado. La imagen del emulador no trae asistente: aquí se hace ese cambio.
  adb shell cmd statusbar send-disable-flag notification-alerts
  adb shell cmd statusbar send-disable-flag none
  sleep 2
  estado_del_sonido "antes de las pruebas"
fi
# El servicio de voz corre en esta computadora; el emulador lo ve como si fuera suyo.
adb reverse tcp:7880 tcp:7880
# Recién encendido, Android sigue atendiendo mensajes del arranque. Una vez quitó el aviso de la segunda prueba antes de mostrarlo.
[ "$api" -lt 34 ] || timeout 120 adb shell am wait-for-broadcast-idle >/dev/null || true
timeout 840 adb shell am instrument -w -r -e additionalTestOutputDir "$fotos" "$paquete.test/androidx.test.runner.AndroidJUnitRunner" | tee resultados/pruebas.txt || echo "Las pruebas no terminaron a tiempo"
# La app se cerró dos veces al terminar de hablar (Android 11 y 14), no siempre: la voz se repite para no dejarlo escapar.
if grep -qE '^OK \(' resultados/pruebas.txt; then
  for vuelta in 1 2 3; do
    timeout 560 adb shell am instrument -w -e class mx.condomia.app.caseta.VozTest "$paquete.test/androidx.test.runner.AndroidJUnitRunner" >resultados/repeticion.txt || true
    grep -E '^OK \(|^Tests run|^[0-9]+\) |crashed' resultados/repeticion.txt | sed "s/^/Repetición $vuelta: /"
    grep -qE '^OK \(' resultados/repeticion.txt || { mv resultados/repeticion.txt resultados/pruebas.txt; break; }
  done
  # Fallaron una vez cada una en Android 16: volver a entrar a la llamada (1 de unas 24) y callar el timbre desde la página. Se repiten más.
  for prueba in VozTest#siLaVozDeLaCasaNoSaleEntraOtraVez LlamadaTest#laPaginaDeCondomiaHablaConLaApp; do
    for vuelta in $(seq 1 10); do
      grep -qE '^OK \(' resultados/pruebas.txt || break 2
      timeout 120 adb shell am instrument -w -e class "mx.condomia.app.caseta.$prueba" "$paquete.test/androidx.test.runner.AndroidJUnitRunner" >resultados/repeticion.txt || true
      grep -E '^OK \(|^Tests run|^[0-9]+\) |crashed' resultados/repeticion.txt | sed "s/^/${prueba#*#} $vuelta: /"
      grep -qE '^OK \(' resultados/repeticion.txt || mv resultados/repeticion.txt resultados/pruebas.txt
    done
  done
fi
[ "$api" -ge 31 ] || estado_del_sonido "después de las pruebas"
adb logcat -d >resultados/registro.txt || true
adb pull "$fotos" resultados/ || true
adb logcat -d -s Pantalla:I | cut -c 32- || true
# Por qué Android quitó, hizo sonar o calló cada aviso (Android 15 en adelante dice el motivo en el último número).
adb logcat -d -b events | grep -E 'notification_(alert|cancel).*condomia' | cut -c 1-200 | tail -200 || true
# Toda la corrida, sin las líneas de cada error: el fallo puede estar al principio.
adb logcat -d -s Caseta chromium:W Capacitor:D WebRtcAudioRecordExternal:W TestRunner:I NotificationService RingtonePlayer Ringtone:W MediaPlayer:W MediaPlayerNative:W | grep -vE 'TestRunner: +at |granting content' | cut -c 1-200 | tail -600 || true
if ! grep -qE '^OK \(' resultados/pruebas.txt; then
  echo '== Qué pantallas se abrieron y se cerraron'
  adb logcat -d -b events -v time | grep -E 'wm_(create|finish|destroy|new_intent|task_removed|task_to_front|set_resumed|stop|on_top)[a-z_]*' | grep -E 'condomia|wm_task' | cut -c 1-220 | tail -400 || true
  grep -E 'ActivityTaskManager|ActivityManager: .*condomia' resultados/registro.txt | cut -c 1-260 | tail -300 || true
  echo '== Cierres inesperados'
  adb shell dumpsys activity exit-info "$paquete" | grep -E 'reason=|description=|timestamp=' | head -30 || true
  grep -E 'ActivityManager: (Killing|Process|Force)|lowmemorykiller|lmkd|[Rr]ender(er)? process|F DEBUG|FATAL' resultados/registro.txt | cut -c 1-260 | tail -40 || true
  adb logcat -d -b crash | cut -c 1-260 | head -120
  exit 1
fi
