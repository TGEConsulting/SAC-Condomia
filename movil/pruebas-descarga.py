#!/usr/bin/env python3
"""Descarga la app desde Chrome en un emulador en español de México, la instala tocando lo que toca una persona y la actualiza.

Uso: pruebas-descarga.py <versión de API> <carpeta con los dos .apk>. Escribe los textos de cada pantalla: de ahí salen los pasos
que se le dan a los vecinos (src/app/residente/app/descargar.tsx).
"""
import http.server, os, re, subprocess, sys, threading, time
import xml.etree.ElementTree as ET

api, carpeta = sys.argv[1], sys.argv[2]
sdk = os.environ["ANDROID_HOME"]
paquete, puerto = "mx.condomia.app", 3100
os.environ["PATH"] = f"{sdk}/platform-tools:{sdk}/emulator:{sdk}/cmdline-tools/latest/bin:" + os.environ["PATH"]
os.environ["ANDROID_AVD_HOME"] = os.path.expanduser("~/.android/avd")
os.makedirs(os.environ["ANDROID_AVD_HOME"], exist_ok=True)
os.makedirs("resultados", exist_ok=True)
nueva = "Condomia-99.0.0.apk"
primera = next(n for n in os.listdir(carpeta) if n != nueva)


def sh(orden, segundos=60, todo=False):
    r = subprocess.run(orden, shell=True, capture_output=True, text=True, timeout=segundos)
    return r.stdout + (r.stderr if todo else "")


adb = lambda orden, segundos=60: sh(f"adb shell {orden}", segundos)


class Condomia(http.server.BaseHTTPRequestHandler):
    """El mismo botón y los mismos encabezados que en Condomia (next.config.ts)."""
    def do_GET(self):
        nombre = os.path.basename(self.path)
        if nombre.endswith(".apk"):
            datos = open(os.path.join(carpeta, nombre), "rb").read()
            cabeceras = {"Content-Type": "application/vnd.android.package-archive", "Content-Disposition": "attachment"}
        else:
            archivo = nueva if nombre == "nueva" else primera
            datos = f'<meta name=viewport content="width=device-width"><h1>Residente</h1><a href="/app/{archivo}" download style="font-size:2em">Descargar la app</a>'.encode()
            cabeceras = {"Content-Type": "text/html; charset=utf-8"}
        self.send_response(200)
        for k, v in {**cabeceras, "Content-Length": str(len(datos))}.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(datos)

    def log_message(self, *_):
        pass


threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", puerto), Condomia).serve_forever, daemon=True).start()

imagen = f"system-images;android-{api};google_apis;x86_64"
sh("yes | sdkmanager --licenses", 120)
sh(f"sdkmanager --install emulator platform-tools '{imagen}'", 600)
sh(f"echo no | avdmanager create avd --force --name vecino --package '{imagen}' --device pixel_6")
emulador = subprocess.Popen("emulator -avd vecino -no-window -no-snapshot -no-boot-anim -gpu swiftshader_indirect -change-locale es-MX".split(), stdout=open("resultados/emulador.txt", "w"), stderr=subprocess.STDOUT)
sh("adb wait-for-device", 300)
for _ in range(150):
    if adb("getprop sys.boot_completed").strip() == "1" and "com.android.chrome" in adb("pm list packages"):
        break
    time.sleep(2)
else:
    sys.exit("El emulador no encendió")
time.sleep(10)
print("Idioma:", adb("getprop persist.sys.locale").strip(), "| Chrome:", (re.search(r"versionName=(\S+)", adb("dumpsys package com.android.chrome")) or ["", "no está"])[1])
sh(f"adb reverse tcp:{puerto} tcp:{puerto}")
adb("\"echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line\"")
adb("am set-debug-app --persistent com.android.chrome")

anterior, cuadro = None, 0


def pantalla():
    """Los nodos con texto de la pantalla. Escribe los textos cuando cambian y guarda una foto."""
    global anterior, cuadro
    adb("uiautomator dump /sdcard/p.xml")
    try:
        nodos = [n.attrib for n in ET.fromstring(sh("adb exec-out cat /sdcard/p.xml")).iter("node")]
    except ET.ParseError:
        return []
    for n in nodos:
        n["dice"] = (n["text"] or n["content-desc"]).strip()
    visto = [n["dice"] + (" [interruptor]" if n["checkable"] == "true" else "") for n in nodos if n["dice"] or n["checkable"] == "true"]
    if visto != anterior:
        anterior = visto
        cuadro += 1
        print(f"  [{cuadro}] {nodos[0]['package'] if nodos else '?'}: " + " | ".join(visto)[:700], flush=True)
        sh(f"adb exec-out screencap -p > resultados/{cuadro:02}.png")
    return nodos


def tocar(n):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", n["bounds"]))
    print("     toca:", n["dice"] or "interruptor", flush=True)
    adb(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")


def version():
    m = re.search(r"versionCode=(\d+)", adb(f"dumpsys package {paquete}"))
    return int(m[1]) if m else 0


def abrir(pagina):
    """Chrome recién instalado a veces no abre a la primera."""
    for _ in range(4):
        orden = f"adb shell am start -W -a android.intent.action.VIEW -d http://localhost:{puerto}/{pagina} -p com.android.chrome"
        print("    ", " / ".join(sh(orden, 90, todo=True).split("\n"))[:400], flush=True)
        for _ in range(8):
            time.sleep(2)
            if any(n["package"] == "com.android.chrome" for n in pantalla()):
                return
    print(adb("logcat -d -b crash,main | grep -iE 'chrome|AndroidRuntime' | tail -40")[:6000])
    sys.exit("Chrome no abrió")


def instalar(pagina, quiero):
    abrir(pagina)
    descargando, permiso, repetido, quieto, fin = False, False, False, 0, time.time() + 300
    while time.time() < fin:
        if version() == quiero:
            return pantalla()
        nodos = pantalla()
        # Ya se instaló: ese «Abrir» se toca después, cuando el mensaje deja de moverse. Tocado antes, a veces solo lo cierra.
        if any(n["package"].endswith("packageinstaller") and n["dice"] == "Abrir" for n in nodos):
            time.sleep(0.5)
            continue
        quieto += 1
        def con(patron):
            return next((n for n in nodos if re.search(patron, n["dice"], re.I)), None)
        ajustes = nodos and nodos[0]["package"] == "com.android.settings"
        if ajustes:
            interruptor = next((n for n in nodos if n["checkable"] == "true"), None)
            if interruptor and interruptor["checked"] == "false" and not permiso:
                tocar(interruptor)
                permiso, quieto = True, 0
            else:
                # Con el permiso ya dado, Android a veces deja encima esta pantalla de la instalación anterior.
                # La persona regresa y ve otra vez el botón de la página: se vale tocarlo una segunda vez, no más.
                if not permiso and not repetido:
                    print("     Android mostró Configuración con el permiso ya dado; regresa y descarga otra vez", flush=True)
                    print(adb("dumpsys activity activities | grep -E '^ *(\\* )?(Task|Hist|topResumed)' | head -20"), flush=True)
                    repetido, descargando = True, False
                adb("input keyevent BACK")
        elif not descargando and con(r"^Descargar la app$"):
            tocar(con(r"^Descargar la app$"))
            descargando = True
        else:
            # El mensaje con «Abrir» dura poco. Si se quitó, se abre desde las notificaciones, como dicen los pasos.
            if quieto > 5 and nodos and nodos[0]["package"] == "com.android.chrome":
                print("     busca la descarga en las notificaciones", flush=True)
                adb("cmd statusbar expand-notifications")
                quieto = 0
            # Chrome también tiene su «Configuración», en su lista de descargas: ahí se toca el archivo.
            for patron in (r"^Descargar de todos modos$|^Descargar de todas formas$|^Conservar$|^Descargar$", r"^Instalar$", r"^Actualizar$", r"^Configuraci[oó]n$|^Ajustes$", r"^Abrir$|^Abrir archivo$", r"^Continuar$|^Permitir$", r"^Usar sin una cuenta$", r"^Condomia-[0-9.]+apk$|^Descarga completa"):
                if con(patron) and not (patron.startswith("^Configuraci") and nodos[0]["package"] == "com.android.chrome"):
                    tocar(con(patron))
                    quieto = 0
                    # El instalador tarda en salir; un segundo toque caería en otra pantalla.
                    if patron.startswith("^Abrir"):
                        for _ in range(8):
                            time.sleep(1)
                            if (pantalla() or nodos)[0]["package"] != nodos[0]["package"]:
                                break
                    break
        time.sleep(1.5)
    print(adb("logcat -d | grep -iE 'PackageInstaller|InstallStart|ActivityTaskManager: START|FileUriExposed|cr_Download' | tail -40")[:8000], flush=True)
    sys.exit(f"No se instaló la versión {quiero}")


def registro():
    print(adb("logcat -d | grep -E 'ActivityTaskManager: START|FATAL EXCEPTION|has died|Displayed' | tail -40")[:8000], flush=True)
    print(adb(f"logcat -d -b events | grep -E 'am_(kill|proc_start|proc_died|crash|anr)' | grep {paquete} | tail -20")[:4000], flush=True)


codigo = int(re.search(r"versionCode='(\d+)'", sh(f"$(ls -d {sdk}/build-tools/*/ | sort -V | tail -1)/aapt2 dump badging {carpeta}/{primera}"))[1])
try:
    print("== Instalar por primera vez", flush=True)
    instalar("", codigo)
    alta = re.search(r"firstInstallTime=(.+)", adb(f"dumpsys package {paquete}"))[1].strip()
    print("ok  se instaló la versión", codigo)
    # Como lo haría la persona: con el «Abrir» que muestra Android al terminar. Si la app se abriera por fuera antes de
    # que saliera ese mensaje, quedaría tapada por él.
    lugar = None
    for _ in range(15):
        nodos = pantalla()
        if any(n["package"] == paquete for n in nodos):
            break  # El toque a «Abrir» ya ocurrió mientras se instalaba.
        boton = next((n for n in nodos if n["package"].endswith("packageinstaller") and n["dice"] == "Abrir"), None)
        # El mensaje entra con movimiento: se toca cuando ya se quedó quieto, o el toque cae en otro lado y solo lo cierra.
        if boton and boton == lugar:
            tocar(boton)
            break
        lugar = boton
        time.sleep(0.3 if boton else 1)
    else:
        registro()
        sys.exit("Android no ofreció abrir la app al terminar de instalarla")
    for _ in range(20):
        time.sleep(2)
        if any(re.search(r"contraseña", n["dice"], re.I) for n in pantalla()):
            print("ok  abre y llega a la pantalla para entrar")
            break
    else:
        registro()
        sys.exit("La app no llegó a la pantalla para entrar")
    print("== Instalar la siguiente encima", flush=True)
    instalar("nueva", 9999)
    if re.search(r"firstInstallTime=(.+)", adb(f"dumpsys package {paquete}"))[1].strip() != alta:
        sys.exit("Se instaló de cero en vez de actualizarse")
    print("ok  se actualizó sin quitar la anterior")
finally:
    emulador.kill()
