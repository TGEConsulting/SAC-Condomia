import type { MetadataRoute } from "next";
import { ZONAS, rutaZona } from "./(publico)/zonas";

const BASE = "https://condomia.mx";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: BASE, changeFrequency: "monthly", priority: 1 },
    { url: `${BASE}/plataforma`, changeFrequency: "monthly", priority: 0.9 },
    ...ZONAS.map((z) => ({ url: `${BASE}${rutaZona(z.slug)}`, changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: `${BASE}/privacidad`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${BASE}/terminos`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
