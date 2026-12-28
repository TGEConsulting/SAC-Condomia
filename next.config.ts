import type { NextConfig } from "next";
import instalador from "./src/lib/instalador-android.json";

const nextConfig: NextConfig = {
  // Lectura de estados de cuenta en PDF (se carga tal cual desde node_modules)
  serverExternalPackages: ["pdfjs-dist"],
  outputFileTracingIncludes: { "/admin/finanzas/conciliacion": ["./node_modules/pdfjs-dist/legacy/build/**/*"] },
  experimental: {
    // Importación de gastos desde Excel/CSV
    serverActions: { bodySizeLimit: "5mb" },
  },
  // La app de Android (docs/APP_ANDROID.md). El enlace fijo siempre da la última versión.
  redirects: async () => (instalador.version && instalador.para !== "nadie" ? [{ source: "/app/condomia.apk", destination: `/app/Condomia-${instalador.version}.apk`, permanent: false }] : []),
  headers: async () => [
    {
      source: "/app/:archivo(Condomia-.*\\.apk)",
      headers: [
        { key: "Content-Type", value: "application/vnd.android.package-archive" },
        { key: "Content-Disposition", value: 'attachment; filename="Condomia.apk"' },
        { key: "Cache-Control", value: "public, max-age=86400" },
      ],
    },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
