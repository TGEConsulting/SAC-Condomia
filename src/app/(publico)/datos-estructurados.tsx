import { CONTACTO } from "./contenido";
import { PREGUNTAS, SERVICIOS } from "./empresa";

const BASE = "https://condomia.mx";

/** Bloque JSON-LD: le dice a los buscadores qué es cada página sin cambiar lo que ve la gente. */
function JsonLd({ datos }: { datos: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(datos).replace(/</g, "\\u003c") }} />;
}

const EMPRESA = {
  "@type": "ProfessionalService",
  "@id": `${BASE}/#empresa`,
  name: "Condomia",
  alternateName: "Condomia Administración de condominios",
  description: "Empresa de administración de condominios en Querétaro: finanzas, cobranza, mantenimiento, seguridad y asambleas, con las cuentas a la vista del comité.",
  url: BASE,
  logo: `${BASE}/icon-512.png`,
  image: `${BASE}/opengraph-image`,
  email: CONTACTO.correo,
  telephone: "+52" + CONTACTO.whatsappVisible.replace(/\s/g, ""),
  address: { "@type": "PostalAddress", addressLocality: "Querétaro", addressRegion: "Qro.", addressCountry: "MX" },
  areaServed: { "@type": "City", name: "Santiago de Querétaro" },
};

/** Portada del sitio: la empresa, sus servicios y las preguntas frecuentes. */
export function DatosEmpresa() {
  return (
    <JsonLd
      datos={{
        "@context": "https://schema.org",
        "@graph": [
          {
            ...EMPRESA,
            hasOfferCatalog: {
              "@type": "OfferCatalog",
              name: "Servicios de administración de condominios",
              itemListElement: SERVICIOS.map((s) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: s.titulo, description: s.texto } })),
            },
          },
          { "@type": "WebSite", "@id": `${BASE}/#sitio`, url: BASE, name: "Condomia", inLanguage: "es-MX", publisher: { "@id": `${BASE}/#empresa` } },
          {
            "@type": "FAQPage",
            mainEntity: PREGUNTAS.map((p) => ({ "@type": "Question", name: p.pregunta, acceptedAnswer: { "@type": "Answer", text: p.respuesta } })),
          },
        ],
      }}
    />
  );
}

/** Landing de la aplicación: SAC Condomia como programa para administrar condominios. */
export function DatosAplicacion({ modulos }: { modulos: string[] }) {
  return (
    <JsonLd
      datos={{
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "SAC Condomia",
        url: `${BASE}/plataforma`,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web, Android, iOS",
        inLanguage: "es-MX",
        description: "Software para administrar condominios: visitas con QR, paquetería, incidencias, rondas, comunicados, cobranza y finanzas en una sola plataforma multi-condominio.",
        featureList: modulos,
        publisher: { "@type": "Organization", name: "Condomia", url: BASE },
      }}
    />
  );
}
