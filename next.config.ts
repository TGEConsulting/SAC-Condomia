import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
