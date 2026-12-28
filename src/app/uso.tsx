import { registroUso } from "@/lib/posthog";
import type { GrupoUso } from "@/lib/uso";
import { RegistroUso } from "./registro-uso";

/** Registro de uso de las pantallas de un rol. No pone nada si faltan las llaves o el condominio no tiene el módulo. */
export function Uso({ grupo, condominioId, modulos }: { grupo: GrupoUso; condominioId: string; modulos: Record<string, boolean> }) {
  const r = registroUso(modulos);
  return r && <RegistroUso {...r} condominio={condominioId} grupo={grupo} />;
}
