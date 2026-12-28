"use client";

import { cerrarSesion } from "@/app/acciones";
import { olvidarCelular } from "@/app/residente/app-celular";

/** Formulario para cerrar la sesión. En la app para celular, además le pide que borre su identificador en Firebase. */
export function Salir({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <form action={cerrarSesion} onSubmit={olvidarCelular} className={className}>
      {children}
    </form>
  );
}
