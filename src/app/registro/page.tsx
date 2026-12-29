import { headers } from "next/headers";
import { dentroDeLaApp } from "@/lib/app-celular-servidor";
import { FormularioRegistro } from "./formulario";

export const metadata = { title: "Crear cuenta" };

export default async function Registro({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const { codigo } = await searchParams;
  const enApp = dentroDeLaApp((await headers()).get("user-agent"));
  return <FormularioRegistro conPrueba={!enApp} codigoInicial={(codigo ?? "").slice(0, 24).toUpperCase()} />;
}
