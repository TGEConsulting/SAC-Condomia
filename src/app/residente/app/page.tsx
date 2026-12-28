import { redirect } from "next/navigation";
import { descargaAndroid } from "@/lib/app-android";
import { contextoRol } from "@/lib/contexto";
import { Tarjeta } from "../tarjeta";
import { Descargar } from "./descargar";

export const metadata = { title: "App para Android · Residente" };

export default async function App() {
  const { supabase, user, unidad, condominio } = await contextoRol(["residente"]);
  const descarga = unidad ? await descargaAndroid(supabase, user.id, condominio.modulos) : null;
  if (!descarga) redirect("/residente");
  return (
    <Tarjeta titulo="App de Condomia para Android" principal>
      <Descargar descarga={descarga} />
    </Tarjeta>
  );
}
