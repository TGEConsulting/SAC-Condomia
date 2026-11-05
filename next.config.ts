import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lectura de estados de cuenta en PDF (se carga tal cual desde node_modules)
  serverExternalPackages: ["pdfjs-dist"],
  outputFileTracingIncludes: { "/admin/finanzas/conciliacion": ["./node_modules/pdfjs-dist/legacy/build/**/*"] },
  experimental: {
    // Importación de gastos desde Excel/CSV
    serverActions: { bodySizeLimit: "5mb" },
  },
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
