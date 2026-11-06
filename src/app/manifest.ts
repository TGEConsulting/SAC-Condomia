import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SAC Condomia",
    short_name: "Condomia",
    description: "Visitas, paquetería, incidencias y cobranza de tu condominio.",
    id: "/panel",
    start_url: "/panel",
    display: "standalone",
    background_color: "#f3f2f2",
    theme_color: "#132c4b",
    lang: "es-MX",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
