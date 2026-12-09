import { ImageResponse } from "next/og";

/** Imagen que se muestra al compartir el sitio en WhatsApp, Facebook, X o LinkedIn. */
export const alt = "Condomia: administración de condominios en Querétaro";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Imagen() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#132c4b", color: "#ffffff", padding: 72 }}>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "#ffb877" }}>Administración de condominios en Querétaro</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 120, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>Condomia</div>
          <div style={{ display: "flex", marginTop: 20, fontSize: 52, fontWeight: 700 }}>Tu condominio en buenas manos.</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 30 }}>
          <div style={{ display: "flex" }}>Con la aplicación SAC Condomia</div>
          <div style={{ display: "flex", background: "#f08a3c", color: "#132c4b", padding: "12px 28px", borderRadius: 14, fontWeight: 800 }}>condomia.mx</div>
        </div>
      </div>
    ),
    size,
  );
}
