import { redirect } from "next/navigation";

/** La pantalla de incidencias ahora vive en la pestaña Comunidad; esta ruta se conserva para enlaces y correos anteriores. */
export default function Reportar() {
  redirect("/residente/comunidad#incidencias");
}
