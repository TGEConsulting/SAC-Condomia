import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { TemaToggle } from "./tema";
import { AdornosNavidad } from "./navidad";
import { Toaster } from "@/components/tge";
import { VentanaConfirmar } from "./confirmar";

// Letra de TGE UI. Se cargan también 700 (cifras) y 800 (los títulos y botones que ya usan font-extrabold).
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://condomia.mx"),
  title: { default: "Condomia: administración de condominios en Querétaro", template: "%s" },
  applicationName: "Condomia",
  appleWebApp: { title: "Condomia" },
  description:
    "Administración de condominios en Querétaro y la aplicación SAC Condomia: visitas, paquetería, incidencias, cobranza y finanzas.",
  openGraph: { siteName: "Condomia", locale: "es_MX", type: "website" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

// Pantalla completa en teléfonos con notch: sin esto, env(safe-area-inset-*) vale 0 en toda la app.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-MX"
      className={`${inter.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=null;try{t=localStorage.getItem("tema")}catch(e){}if(t!=="dark"&&t!=="light")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`,
          }}
        />
      </head>
      <body className="suave min-h-full flex flex-col">
        <TemaToggle />
        <AdornosNavidad />
        {children}
        <Toaster />
        <VentanaConfirmar />
      </body>
    </html>
  );
}
