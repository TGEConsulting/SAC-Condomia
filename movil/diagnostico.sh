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
adb logcat -G 64M
P=mx.condomia.app.caseta
fin=$((SECONDS + 1500)); n=0; mal=0
while [ $SECONDS -lt $fin ]; do
  n=$((n + 1)); inicio=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  case $cual in
    pagina) clases="$P.LlamadaTest";;
    voz) clases="$P.VozTest";;
    cifrado) clases="$P.CifradoTest";; # recién instalada, como en la corrida que falló
    cifrado-sin) clases="$P.CifradoTest";;
  esac
  if [ "$cual" = cifrado ]; then
    adb shell pm uninstall "$paquete" >/dev/null; adb shell pm uninstall "$paquete.test" >/dev/null
    adb install -r -g "$(find "$apks" -name app-debug.apk)" >/dev/null; adb install -r "$(find "$apks" -name app-debug-androidTest.apk)" >/dev/null
  fi
  adb logcat -b all -c
  timeout 560 adb shell am instrument -w -e class "$clases" "$paquete.test/androidx.test.runner.AndroidJUnitRunner" >/tmp/r.txt
  adb logcat -d >/tmp/log.txt; adb logcat -d -b events >/tmp/ev.txt
  d=$(grep -oE 'DIAG (voz en|conexión|llegó).*' /tmp/log.txt | cut -c 6-90 | tr '\n' ';')
  if grep -q '^OK (' /tmp/r.txt; then echo "vuelta $n: bien; $d"
  else
    mal=$((mal + 1)); echo "vuelta $n: MAL; $d"
    grep -E '^[0-9]+\)|Error|Exception|at mx|crashed' /tmp/r.txt | head -12
    if [ $mal -le 5 ]; then
      t=$(grep -m1 'TestRunner: failed:' /tmp/log.txt | grep -oE 'failed: [A-Za-z]+' | cut -c 9-)
      sed -n "/started: $t(/,/finished: $t(/p" /tmp/log.txt >/tmp/v.txt
      pid=$(grep -m1 'TestRunner: started' /tmp/v.txt | awk '{print $3}')
      echo "--- $t"; grep -E " $pid |NotificationService|DIAG|MINI|PACKAGE" /tmp/v.txt | grep -vE 'TestRunner: +at|	at |Choreographer|ViewRoot|InsetsC' | cut -c 1-3300 | awk '/MINI/ || length($0) < 3300 {print (/MINI/ ? $0 : substr($0, 1, 300))}' | tail -900
      echo "--- avisos"; grep -E 'notification_(enqueue|cancel|cancel_all|alert)|am_(kill|proc)|package' /tmp/ev.txt | grep condomia | cut -c 1-300 | tail -60
      if [ "$cual" = voz ]; then echo "--- servicio de voz"; docker logs --since "$inicio" voz 2>&1 | grep -A100000 "$(awk 'NR==1{print substr($2,1,5)}' /tmp/v.txt)" | cut -c 1-330 | tail -400; fi
    fi
  fi
done
echo "RESULTADO $cual en Android $api: $mal de $n fallaron"
adb emu kill
