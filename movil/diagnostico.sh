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
L=mx.condomia.app.caseta.LlamadaTest; V=mx.condomia.app.caseta.VozTest; C=mx.condomia.app.caseta.CifradoTest
case $cual in
  pagina) clases="$L#siFallaLaRedDejaIntentarDeNuevo,$L#siSeCierraElMotorDeLaPaginaLaLlamadaSigue"; extra=();;
  atras-una) clases="$V#autorizaRapidoConLaAppAtras"; extra=(-e unaPorUna 1);;
  atras-varias) clases="$V#autorizaRapidoConLaAppAtras"; extra=();;
  cifrado) clases="$C#noAbreLoAlteradoNiLoDeOtroCelular,$C#unAvisoCifradoSeLee,$C#loQueNoSePuedeAbrirNoSeMuestraNiSuena,$C#unaLlamadaCifradaSuena"; extra=();;
esac
fin=$((SECONDS + 1300)); n=0; mal=0
while [ $SECONDS -lt $fin ]; do
  n=$((n + 1)); inicio=$(date -u +%Y-%m-%dT%H:%M:%SZ); adb logcat -c; adb logcat -b events -c
  timeout 200 adb shell am instrument -w -e class "$clases" "${extra[@]}" "$paquete.test/androidx.test.runner.AndroidJUnitRunner" >/tmp/r.txt
  d=$(adb logcat -d -s Caseta:W | grep -o "DIAG.*" | cut -c 1-120 | tr '\n' ';')
  if grep -q '^OK (' /tmp/r.txt; then echo "vuelta $n: bien; $d"; else
    mal=$((mal + 1)); echo "vuelta $n: MAL; $d"
    grep -E '^[0-9]+\)|Error|Exception|at mx' /tmp/r.txt | head -8
    if [ $mal -le 4 ]; then
      adb logcat -d -s DIAG:I MINI:I Caseta:W TestRunner:I NotificationService:I | grep -vE 'TestRunner: +at|	at ' | cut -c 1-3400
      if [[ $cual = atras* ]]; then
        pid=$(adb logcat -d -s TestRunner:I | grep -m1 started | awk '{print $3}')
        echo "--- app"; adb logcat -d --pid="$pid" | grep -vE 'TestRunner: +at|	at |chromium|Choreographer|ViewRoot|InsetsC' | cut -c 1-300 | tail -500
        echo "--- servicio de voz"; docker logs --since "$inicio" voz 2>&1 | cut -c 1-300 | tail -200
      fi
      adb logcat -d -b events | grep -E 'notification_(enqueue|cancel|cancel_all|alert).*condomia' | cut -c 1-300 | tail -40
    fi
  fi
done
echo "RESULTADO $cual en Android $api: $mal de $n fallaron"
adb emu kill
