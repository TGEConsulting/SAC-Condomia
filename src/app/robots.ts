import type { MetadataRoute } from "next";

/** Los buscadores solo recorren el sitio público; lo demás pide sesión. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/residente", "/vigilante", "/comite", "/contador", "/maestro", "/proveedor", "/panel", "/api/", "/pase/", "/encuesta/", "/imprimir/", "/recibo/", "/invitacion", "/registro", "/recuperar", "/seleccionar-condominio", "/login"],
    },
    sitemap: "https://condomia.mx/sitemap.xml",
    host: "https://condomia.mx",
  };
}
