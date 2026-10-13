import { redirect } from "next/navigation";
import { contextoRol } from "@/lib/contexto";

export default async function Contador() {
  await contextoRol(["contador"]);
  redirect("/contador/finanzas");
}
