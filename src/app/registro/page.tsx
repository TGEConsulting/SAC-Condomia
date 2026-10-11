import { FormularioRegistro } from "./formulario";

export default async function Registro({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const { codigo } = await searchParams;
  return <FormularioRegistro codigoInicial={(codigo ?? "").slice(0, 24).toUpperCase()} />;
}
