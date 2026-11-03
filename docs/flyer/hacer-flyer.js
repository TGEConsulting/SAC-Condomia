// Genera el flyer de la encuesta (SVG + PNG + PDF-ready) con el QR a la aplicación.
const fs = require("fs");
const path = require("path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { QRCodeSVG } = require("qrcode.react");
const sharp = require("sharp");

const URL_APP = "https://condomia.mx";
const W = 1275, H = 1650; // carta a 150 ppi
const qr = renderToStaticMarkup(React.createElement(QRCodeSVG, { value: URL_APP, size: 300, bgColor: "#ffffff", fgColor: "#132c4b", level: "M", marginSize: 0 }));
const vb = /viewBox="([^"]+)"/.exec(qr)[1];
const qrInner =qr.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
const logo = "data:image/png;base64," + fs.readFileSync(path.join(__dirname, "../../public/logo.png")).toString("base64");

const paso = (n, y, titulo, texto, color) => `
  <g transform="translate(90 ${y})">
    <circle cx="48" cy="48" r="48" fill="${color}" stroke="#132c4b" stroke-width="6"/>
    <text x="48" y="68" font-size="58" font-weight="900" text-anchor="middle" fill="#132c4b">${n}</text>
    <text x="130" y="42" font-size="40" font-weight="900" fill="#ffffff">${titulo}</text>
    <text x="130" y="86" font-size="31" fill="#fff4cf">${texto}</text>
  </g>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif">
  <defs>
    <linearGradient id="fondo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#132c4b"/><stop offset="1" stop-color="#1d6fa5"/></linearGradient>
    <linearGradient id="sol" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff8a1f"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#fondo)"/>
  <!-- formas decorativas -->
  <circle cx="1170" cy="120" r="260" fill="#8cc56f" opacity="0.28"/>
  <circle cx="60" cy="1000" r="230" fill="#ff8a1f" opacity="0.22"/>
  <circle cx="1230" cy="1330" r="200" fill="#ffd23f" opacity="0.22"/>
  <g opacity="0.08" fill="#ffffff">
    <rect x="860" y="360" width="120" height="260" rx="8"/><rect x="1000" y="300" width="150" height="320" rx="8"/><rect x="1170" y="400" width="110" height="220" rx="8"/>
  </g>

  <!-- logo y marca -->
  <rect x="70" y="50" width="130" height="150" rx="22" fill="#ffffff"/>
  <image href="${logo}" x="82" y="60" width="106" height="128" preserveAspectRatio="xMidYMid meet"/>
  <text x="225" y="110" font-size="46" font-weight="900" fill="#ffffff">SAC Condomia</text>
  <text x="225" y="152" font-size="30" fill="#c9e7ff">Condominio Bosque de Ahuehuetes</text>

  <!-- gancho -->
  <g transform="rotate(-3 640 330)">
    <rect x="60" y="250" width="1155" height="150" rx="26" fill="url(#sol)" stroke="#132c4b" stroke-width="8"/>
    <text x="640" y="345" font-size="76" font-weight="900" text-anchor="middle" fill="#132c4b">¡TU OPINIÓN CUENTA!</text>
  </g>
  <text x="640" y="500" font-size="62" font-weight="900" text-anchor="middle" fill="#ffffff">Construyamos el futuro</text>
  <text x="640" y="575" font-size="62" font-weight="900" text-anchor="middle" fill="#8cc56f">de nuestro condominio</text>
  <text x="640" y="650" font-size="34" text-anchor="middle" fill="#e6f3ff">Decide qué inversiones protegerán el valor de tu casa,</text>
  <text x="640" y="695" font-size="34" text-anchor="middle" fill="#e6f3ff">mejorarán la seguridad y nuestra calidad de vida.</text>

  <!-- pasos -->
  <rect x="60" y="745" width="1155" height="420" rx="34" fill="#0d2038" opacity="0.55"/>
  ${paso(1, 775, "Entra a la aplicación", "Abre condomia.mx o escanea el código QR", "#ffd23f")}
  ${paso(2, 905, "Ve a «Comunidad»", "Pulsa «Responder encuesta»", "#8cc56f")}
  ${paso(3, 1035, "Responde en unos 15 minutos", "Resultados agregados, presentados en asamblea", "#ff8a1f")}

  <!-- QR -->
  <rect x="60" y="1195" width="1155" height="360" rx="34" fill="#ffffff" stroke="#8cc56f" stroke-width="10"/>
  <g transform="translate(110 1225)">
    <rect x="-20" y="-20" width="340" height="340" rx="20" fill="#ffffff"/>
    <svg x="0" y="0" width="300" height="300" viewBox="${vb}">${qrInner}</svg>
  </g>
  <text x="480" y="1290" font-size="44" font-weight="900" fill="#132c4b">Escanea y participa hoy</text>
  <text x="480" y="1345" font-size="32" fill="#132c4b">Entra con tu cuenta de SAC Condomia.</text>
  <text x="480" y="1395" font-size="32" fill="#132c4b">Máximo 2 respuestas por casa.</text>
  <rect x="480" y="1425" width="680" height="84" rx="42" fill="#132c4b"/>
  <text x="820" y="1482" font-size="40" font-weight="900" text-anchor="middle" fill="#ffd23f">condomia.mx</text>

  <text x="640" y="1612" font-size="26" text-anchor="middle" fill="#c9e7ff">Fecha límite: 12 de noviembre   ·   Una solución de TGE Consulting</text>
</svg>`;

(async () => {
  const dir = __dirname;
  fs.writeFileSync(path.join(dir, "flyer-encuesta.svg"), svg);
  await sharp(Buffer.from(svg), { density: 150 }).png().toFile(path.join(dir, "flyer-encuesta.png"));
  await sharp(Buffer.from(svg), { density: 150 }).jpeg({ quality: 92 }).toFile(path.join(dir, "flyer-encuesta.jpg"));
  console.log("listo");
})();
