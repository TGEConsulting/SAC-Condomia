// Lo que manda la app de Android: no viene de una página web sino de la app, y Supabase Auth lo tiene que reconocer por su firma.
// Hace de celular: crea la llave, firma el reto y prueba también con la firma de otra app, sin huella y con otra llave.
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
const API = "http://127.0.0.1:9999", APP = `android:apk-key-hash:${process.env.FIRMA}`;
let malas = 0; const di = (n, ok, x) => { console.log(`${ok ? "ok  " : "FALLA "}${n}${ok ? "" : " → " + JSON.stringify(x)}`); if (!ok) malas++; };
const pide = async (ruta, cuerpo, tk) => { const r = await fetch(API + ruta, { method: "POST", headers: { "content-type": "application/json", ...(tk ? { authorization: `Bearer ${tk}` } : {}) }, body: JSON.stringify(cuerpo) }); return { st: r.status, d: await r.json() }; };
const u = (b) => Buffer.from(b).toString("base64url"), sha = (b) => createHash("sha256").update(b).digest();
const cab = (t, n) => (n < 24 ? Buffer.from([(t << 5) | n]) : n < 256 ? Buffer.from([(t << 5) | 24, n]) : Buffer.from([(t << 5) | 25, n >> 8, n & 255]));
const cbor = (v) => typeof v === "number" ? (v >= 0 ? cab(0, v) : cab(1, -1 - v)) : typeof v === "string" ? Buffer.concat([cab(3, Buffer.byteLength(v)), Buffer.from(v)]) : Buffer.isBuffer(v) ? Buffer.concat([cab(2, v.length), v]) : Buffer.concat([cab(5, v.size), ...[...v].flatMap(([k, x]) => [cbor(k), cbor(x)])]);
const celular = () => { const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" }), j = publicKey.export({ format: "jwk" }); return { id: randomBytes(32), privateKey, cose: cbor(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(j.x, "base64url")], [-3, Buffer.from(j.y, "base64url")]])) }; };
const datos = (type, challenge, origin) => Buffer.from(JSON.stringify({ type, challenge, origin, androidPackageName: "mx.condomia.app" }));
const crear = (c, o, origen = APP) => ({ id: u(c.id), rawId: u(c.id), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: u(datos("webauthn.create", o.challenge, origen)), attestationObject: u(cbor(new Map([["fmt", "none"], ["attStmt", new Map()], ["authData", Buffer.concat([sha(o.rp.id), Buffer.from([0x45, 0, 0, 0, 0]), Buffer.alloc(16), Buffer.from([0, 32]), c.id, c.cose])]]))), transports: ["internal"] } });
const usar = (c, o, persona, origen = APP) => { const a = Buffer.concat([sha(o.rpId), Buffer.from([0x05, 0, 0, 0, 0])]), cd = datos("webauthn.get", o.challenge, origen); return { id: u(c.id), rawId: u(c.id), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: u(cd), authenticatorData: u(a), signature: u(sign("sha256", Buffer.concat([a, sha(cd)]), c.privateKey)), userHandle: persona } }; };
const alta = await pide("/signup", { email: `app-${Date.now()}@ejemplo.test`, password: "Inventada1234" }), tk = alta.d.access_token;
const registrar = async (c, origen) => { const r = (await pide("/passkeys/registration/options", {}, tk)).d; return { ...(await pide("/passkeys/registration/verify", { challenge_id: r.challenge_id, credential: crear(c, r.options, origen) }, tk)), persona: r.options.user.id }; };
const entrar = async (c, persona, origen) => { const r = (await pide("/passkeys/authentication/options", {})).d; const credential = usar(c, r.options, persona, origen); return { ...(await pide("/passkeys/authentication/verify", { challenge_id: r.challenge_id, credential })), otra: () => pide("/passkeys/authentication/verify", { challenge_id: r.challenge_id, credential }) }; };
const c = celular(), a = await registrar(c);
di("la app de Condomia, con su firma, puede guardar la llave", a.st === 200 && !!a.d.id, a);
const e = await entrar(c, a.persona);
di("  y entrar con ella", e.st === 200 && !!e.d.access_token, e);
const repetida = await e.otra();
di("  la misma respuesta no sirve dos veces", repetida.st >= 400, repetida);
const falsa = "android:apk-key-hash:" + u(randomBytes(32));
let x = await registrar(celular(), falsa); di("otra app no puede guardar una llave", x.st >= 400, x);
x = await entrar(c, a.persona, falsa); di("  ni entrar con la de Condomia", x.st >= 400, x);
x = await entrar({ ...celular(), id: c.id }, a.persona); di("una llave falsa con el mismo número no entra", x.st >= 400, x);
x = await entrar(celular(), a.persona); di("una llave que nadie activó no entra", x.st >= 400 && /^webauthn_(verification_failed|credential_not_found)$/.test(x.d.error_code), x);
process.exit(malas ? 1 : 0);
