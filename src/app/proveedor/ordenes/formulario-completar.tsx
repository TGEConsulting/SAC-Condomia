"use client";

import { useState } from "react";
import { campo, Etiqueta } from "@/app/admin/ui";
import { FotoInput } from "@/app/foto-input";
import { BotonConfirmar } from "@/app/admin/componentes";

const CAMPOS = ["evidencia", "foto", "foto2", "foto3"];
const hayEvidencia = (form: HTMLFormElement) => {
  const datos = new FormData(form);
  return CAMPOS.some((k) => String(datos.get(k) ?? "").trim());
};

/**
 * Reporte de una orden en proceso. Antes de enviar revisa en el teléfono que haya descripción o al menos una foto,
 * para que el aviso salga junto al formulario y no se pierda lo ya escrito o las fotos ya subidas.
 */
export function FormularioCompletar({ accion, condominioId }: { accion: (formData: FormData) => void | Promise<void>; condominioId: string }) {
  const [falta, setFalta] = useState(false);
  return (
    <form
      action={accion}
      className="space-y-2"
      onSubmit={(e) => {
        if (hayEvidencia(e.currentTarget)) return;
        e.preventDefault();
        setFalta(true);
      }}
      onInput={() => setFalta(false)}
    >
      <Etiqueta tono="azul">En proceso</Etiqueta>
      <p className="text-sm text-mute">Para reportar tu trabajo describe lo realizado, sube fotos o ambas cosas.</p>
      <label className="block text-sm font-semibold">
        Descripción del trabajo
        <textarea name="evidencia" rows={3} maxLength={2000} placeholder="Describe lo realizado" className={`${campo} py-2 font-normal`} />
      </label>
      <FotoInput name="foto" condominioId={condominioId} carpeta="evidencias" etiqueta="Foto de evidencia 1" camara={false} />
      <FotoInput name="foto2" condominioId={condominioId} carpeta="evidencias" etiqueta="Foto de evidencia 2 (opcional)" camara={false} />
      <FotoInput name="foto3" condominioId={condominioId} carpeta="evidencias" etiqueta="Foto de evidencia 3 (opcional)" camara={false} />
      {falta && (
        <p role="alert" className="rounded-lg bg-red-soft p-3 text-sm font-semibold text-red">
          Describe el trabajo realizado o sube al menos una foto antes de completar la orden.
        </p>
      )}
      {/* La revisión va antes de la confirmación: sin evidencia no se pregunta nada. */}
      <div
        onClickCapture={(e) => {
          const form = e.currentTarget.closest("form");
          if (!form || hayEvidencia(form)) return setFalta(false);
          e.preventDefault();
          e.stopPropagation();
          setFalta(true);
        }}
      >
        <BotonConfirmar mensaje="¿Completar la orden? Tu evidencia se envía a la administración y la orden sale de tu lista." className="min-h-12 w-full touch-manipulation border-2 border-navy bg-green font-extrabold text-tinta-fija">
          Subir evidencia y completar
        </BotonConfirmar>
      </div>
    </form>
  );
}
