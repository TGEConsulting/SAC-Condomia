#!/usr/bin/env bash
# Prueba completa de la voz, sin cuentas ni llaves reales. Requiere PostgreSQL (PGHOST, PGPORT, PGUSER), Google Chrome,
# livekit-server escuchando en :7880 con --dev, y «npm ci» y «npm install --no-save playwright-core» ya hechos.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=anonima SUPABASE_SERVICE_ROLE_KEY=servicio PGDATABASE=prueba_voz
# Llaves de un solo uso para los avisos. hablar.mjs hace de Google en :54322, así que no sale nada a internet.
eval "$(npx web-push generate-vapid-keys --json | node -pe 'const k = JSON.parse(require("fs").readFileSync(0, "utf8")); `export NEXT_PUBLIC_VAPID_PUBLIC_KEY=${k.publicKey} VAPID_PRIVATE_KEY=${k.privateKey}`')"
FIREBASE_CUENTA_DE_SERVICIO=$(node -pe 'JSON.stringify({ project_id: "prueba", client_email: "avisos@prueba.test", token_uri: "http://127.0.0.1:54322/token", private_key: require("crypto").generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } }).privateKey })')
export FIREBASE_CUENTA_DE_SERVICIO FIREBASE_URL=http://127.0.0.1:54322 CRON_SECRET=secreto-de-prueba
# La llave de Apple también es de un solo uso; iphone.mjs hace de Apple en :54323.
APNS_LLAVE=$(node -pe 'require("crypto").generateKeyPairSync("ec", { namedCurve: "P-256", privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } }).privateKey')
export APNS_LLAVE APNS_LLAVE_ID=LLAVE12345 APNS_EQUIPO=EQUIPO1234 APNS_URL=http://127.0.0.1:54323
bash pruebas/voz/preparar.sh
[ -n "${SIN_COMPILAR:-}" ] || npx next build | tail -3
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
mkdir -p resultados
node pruebas/voz/puente.mjs >resultados/puente.txt 2>&1 &
# devkey y secret son las llaves públicas de «livekit-server --dev».
LIVEKIT_URL=ws://localhost:7880 LIVEKIT_API_KEY=devkey LIVEKIT_API_SECRET=secret npx next start -p 3100 >resultados/condomia.txt 2>&1 &
FIREBASE_CUENTA_DE_SERVICIO='' APNS_LLAVE='' npx next start -p 3101 >resultados/condomia-sin-voz.txt 2>&1 &
for p in 3100 3101; do curl -s --retry 30 --retry-delay 1 --retry-connrefused -o /dev/null "http://localhost:$p/login"; done
node pruebas/voz/hablar.mjs || { tail -n 20 resultados/puente.txt resultados/condomia.txt; exit 1; }
# La casa llama a la caseta: base limpia y los mismos servicios.
bash pruebas/voz/preparar.sh >/dev/null
node pruebas/voz/aviso-casa.mjs
node pruebas/voz/casa-llama.mjs || { tail -n 20 resultados/puente.txt resultados/condomia.txt; exit 1; }
# Lo que le llega a un iPhone: otra vez con la base limpia.
bash pruebas/voz/preparar.sh >/dev/null
node pruebas/voz/iphone.mjs || { tail -n 20 resultados/puente.txt resultados/condomia.txt; exit 1; }
