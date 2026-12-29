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
  // «condomia-prueba.apk», la que solo prueba el superadministrador, si hay una.
  redirects: async () => {
    const { para, version, prueba } = instalador as typeof instalador & { prueba?: { version: string } };
    if (!version || para === "nadie") return [];
    const llevar = (enlace: string, v: string) => ({ source: `/app/${enlace}.apk`, destination: `/app/Condomia-${v}.apk`, permanent: false });
    return [llevar("condomia", version), ...(prueba ? [llevar("condomia-prueba", prueba.version)] : [])];
  },
  headers: async () => [
    {
      source: "/app/:archivo(Condomia-.*\\.apk)",
      headers: [
        { key: "Content-Type", value: "application/vnd.android.package-archive" },
        { key: "Content-Disposition", value: "attachment" },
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
