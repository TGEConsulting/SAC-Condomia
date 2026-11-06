import { NextResponse } from "next/server";
import { despacharPush } from "@/lib/push";

/**
 * La base de datos llama aquí cada vez que se crean avisos, para entregarlos de inmediato al teléfono.
 * No recibe datos ni los devuelve: solo entrega los avisos que ya estaban pendientes, cada uno a su dueño y una sola vez.
 */
export async function POST() {
  await despacharPush().catch(() => 0);
  return new NextResponse(null, { status: 204 });
}
