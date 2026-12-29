#!/usr/bin/env python3
"""Quien ya descargó la app de Condomia recibe la de Google Play encima, sin perder nada, y la caseta le suena igual.

Uso: pruebas-tienda.py <versión de API> <.apk directo> <.apk hecho con el paquete de Google Play>
"""
import base64, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

api, directa, tienda = sys.argv[1:4]
sdk, paquete = os.environ["ANDROID_HOME"], "mx.condomia.app"
os.environ["PATH"] = f"{sdk}/platform-tools:{sdk}/emulator:{sdk}/cmdline-tools/latest/bin:" + os.environ["PATH"]
os.environ["ANDROID_AVD_HOME"] = os.path.expanduser("~/.android/avd")
os.makedirs(os.environ["ANDROID_AVD_HOME"], exist_ok=True)
os.makedirs("resultados", exist_ok=True)


def sh(orden, segundos=90):
    r = subprocess.run(orden, shell=True, capture_output=True, text=True, timeout=segundos)
    return r.stdout + r.stderr


adb = lambda orden, segundos=60: sh(f"adb shell {orden}", segundos)


def revisar(que, bien, detalle=""):
    print(("ok  " if bien else "FALLA ") + que + ("" if bien else f": {detalle}"), flush=True)
    if not bien:
        print(sh("adb logcat -d -b crash")[-3000:])
        sys.exit(1)


def espera(que, f, segundos=30):
    for _ in range(segundos * 2):
        if v := f():
            return v
        time.sleep(0.5)
    revisar(que, False, "no pasó a tiempo")


def nodos():
    adb("uiautomator dump /sdcard/p.xml")
    try:
        return [n.attrib for n in ET.fromstring(subprocess.run("adb exec-out cat /sdcard/p.xml", shell=True, capture_output=True, text=True).stdout).iter("node")]
    except ET.ParseError:
        return []


con_texto = lambda t: next((n for n in nodos() if n["text"] == t and n["enabled"] == "true"), None)


def tocar(n):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", n["bounds"]))
    adb(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")


def foto(nombre):
    """Guarda la pantalla. Con FOTOS=1 también la escribe en el registro, para poder verla sin bajar archivos."""
    png = subprocess.run("adb exec-out screencap -p", shell=True, capture_output=True).stdout
    open(f"resultados/{nombre}.png", "wb").write(png)
    if os.environ.get("FOTOS"):
        print(f"FOTO {nombre} " + base64.b64encode(png).decode(), flush=True)


dato = lambda clave: (re.search(rf"{clave}=(.+)", adb(f"dumpsys package {paquete}")) or ["", ""])[1].strip()
viva = lambda: bool(re.search(r"^\d", adb(f"pidof {paquete}")))

imagen = f"system-images;android-{api};google_apis;x86_64"
sh("yes | sdkmanager --licenses", 120)
sh(f"sdkmanager --install emulator platform-tools '{imagen}'", 600)
sh(f"echo no | avdmanager create avd --force --name tienda --package '{imagen}' --device pixel_6")
emulador = subprocess.Popen("emulator -avd tienda -no-window -no-snapshot -no-boot-anim -gpu swiftshader_indirect".split(), stdout=open("resultados/emulador.txt", "w"), stderr=subprocess.STDOUT)
try:
    sh("adb wait-for-device", 300)
    # Sin -change-locale: reinicia Android ya encendido y corta la instalación a la mitad.
    espera("el emulador enciende", lambda: adb("getprop sys.boot_completed").strip() == "1" and "package:android" in adb("pm list packages"), 300)
    time.sleep(15)
    sh("adb root")
    sh("adb wait-for-device", 60)
    for a in ("window_animation_scale", "transition_animation_scale", "animator_duration_scale"):
        adb(f"settings put global {a} 0")

    r = sh(f"adb install '{directa}'", 180)
    revisar("se instala la que se descarga de Condomia", "Success" in r, r)
    antes, alta = int(re.match(r"\d+", dato("versionCode"))[0]), dato("firstInstallTime")
    dueno = adb(f"stat -c %U /data/data/{paquete}").strip()
    adb(f"\"mkdir -p /data/data/{paquete}/files && echo sesion > /data/data/{paquete}/files/marca && chown -R {dueno}:{dueno} /data/data/{paquete}/files\"")

    r = sh(f"adb install -r -i com.android.vending '{tienda}'", 180)
    revisar("la de Google Play se instala encima, con la misma firma", "Success" in r, r)
    ahora = int(re.match(r"\d+", dato("versionCode"))[0])
    revisar(f"sube de versión ({antes} a {ahora})", ahora > antes)
    revisar("no se instaló de cero", dato("firstInstallTime") == alta)
    revisar("conserva lo guardado", adb(f"cat /data/data/{paquete}/files/marca").strip() == "sesion")
    revisar("Android anota a Google Play como quien la instaló", "com.android.vending" in dato("installerPackageName"), dato("installerPackageName"))

    for intento in (1, 2):
        adb("logcat -b events -c")
        adb(f"am start -W -n {paquete}/.MainActivity")
        time.sleep(12)
        porque = "" if viva() else adb(f"logcat -d -b events | grep -E 'am_(kill|proc_start|proc_died|crash|anr)' | grep {paquete}")
        # En el simulador, los servicios de Google a veces se reinician y Android cierra con ellos a las apps que los estaban usando.
        # Solo con esa causa escrita por Android se abre otra vez; con cualquier otra, falla.
        if intento == 2 or not re.search(r"am_kill.*depends on provider com\.google\.android\.gms", porque):
            break
        print("     Android cerró la app junto con los servicios de Google; se abre otra vez\n" + porque, flush=True)
    revisar("abre", viva(), porque)
    foto("1-abre")

    # Los permisos que da la persona en «Timbre de la caseta».
    if int(api) >= 33:
        adb(f"pm grant {paquete} android.permission.POST_NOTIFICATIONS")
    adb(f"pm grant {paquete} android.permission.RECORD_AUDIO")
    adb(f"appops set {paquete} USE_FULL_SCREEN_INTENT allow")
    adb(f"am start -W -n {paquete}/.caseta.AjustesTimbreActivity")
    boton = espera("la pantalla del timbre", lambda: con_texto("Probar en 10 segundos"))
    foto("2-permisos")
    tocar(boton)
    time.sleep(1)
    adb("input keyevent KEYCODE_SLEEP")
    revisar("la pantalla se apaga", "Awake" not in adb("dumpsys power | grep mWakefulness="))
    espera("la llamada enciende la pantalla y ofrece autorizar", lambda: con_texto("Autorizar"), 40)
    foto("3-llamada")
    sonando = lambda: re.search(r"(?s)mx\.condomia\.app.{0,4000}?category=call", adb("dumpsys notification --noredact"))
    revisar("suena como llamada", bool(sonando()))
    tocar(con_texto("No autorizar"))
    espera("se calla al responder", lambda: not con_texto("Autorizar"), 15)
    if os.environ.get("FOTOS"):
        # Para la ficha de la tienda: la misma llamada de prueba con nombres inventados. Root puede iniciar el timbre sin pasar por la app.
        time.sleep(4)
        adb("input keyevent KEYCODE_SLEEP")
        vence = int(float(adb("cat /proc/uptime").split()[0]) * 1000) + 45000
        adb(f"\"am start-foreground-service -n {paquete}/.caseta.TimbreService -a sonar --es id prueba --es intento ficha --es titulo 'Llaman de la caseta' --es cuerpo 'Visita: Mariana Ruiz' --el venceEn {vence} --ez prueba true --ez voz true\"")
        espera("la pantalla para la ficha", lambda: con_texto("Contestar y hablar"), 30)
        foto("4-ficha")
        tocar(con_texto("No autorizar"))
    revisar("sigue viva, sin cierres", "FATAL" not in sh("adb logcat -d -b crash"))
finally:
    emulador.kill()
