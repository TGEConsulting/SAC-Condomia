"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { esNavidad } from "@/lib/temporada";

const sinCambios = () => () => {};

// Posición (%), tamaño (px), duración (s), retraso (s) y deriva horizontal (px) de cada copo.
const COPOS: [number, number, number, number, number][] = [
  [4, 12, 17, 0, 24],
  [13, 9, 22, 6, -18],
  [22, 14, 19, 11, 30],
  [31, 10, 25, 3, -26],
  [40, 12, 20, 14, 16],
  [49, 9, 23, 8, -20],
  [58, 14, 18, 1, 22],
  [67, 10, 26, 12, -30],
  [76, 12, 21, 5, 18],
  [85, 9, 24, 16, -16],
  [93, 13, 19, 9, 26],
];

const ESFERAS =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='16' viewBox='0 0 96 16'%3E%3Cpath d='M0 1 Q24 4 48 1 T96 1' fill='none' stroke='%23b8923a' stroke-width='1'/%3E%3Ccircle cx='14' cy='8' r='4' fill='%23d9ae4f'/%3E%3Ccircle cx='12.8' cy='6.8' r='1.2' fill='%23f6e3a8'/%3E%3Ccircle cx='46' cy='7' r='3.5' fill='%23fffdf7' stroke='%23c9a24b' stroke-width='1'/%3E%3Cpath d='M78 3.5l1.3 2.7 3 .4-2.2 2 .6 3-2.7-1.5-2.7 1.5.6-3-2.2-2 3-.4z' fill='%23d9ae4f'/%3E%3C/svg%3E\")";

/** Adornos sencillos para toda la aplicación: tira de esferas arriba y nieve ligera. Solo en temporada. */
export function AdornosNavidad() {
  const activo = useSyncExternalStore(sinCambios, esNavidad, () => false);
  if (!activo) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[45] overflow-hidden">
      {/* Por encima de las barras superiores fijas (z-40) y por debajo de ventanas y del botón de tema (z-50). */}
      <div className="absolute inset-x-0 top-0 h-5 bg-[length:120px_20px] md:h-6 md:bg-[length:144px_24px]" style={{ backgroundImage: ESFERAS, backgroundRepeat: "repeat-x" }} />
      {COPOS.map(([x, tam, dur, retraso, deriva], i) => (
        <span
          key={i}
          className="nav-copo"
          style={
            {
              left: `${x}%`,
              fontSize: tam,
              animationDuration: `${dur}s`,
              animationDelay: `-${retraso}s`,
              color: i % 3 === 0 ? "#c9a24b" : "#9db4cc",
              "--deriva": `${deriva}px`,
            } as CSSProperties
          }
        >
          ❄
        </span>
      ))}
    </div>
  );
}

// Copos dentro del árbol: x, radio, duración (s), retraso (s).
const NIEVE: [number, number, number, number][] = [
  [8, 1.3, 5, 0],
  [15, 1, 6.5, 2.2],
  [23, 1.2, 5.6, 4],
  [30, 0.9, 7, 1.2],
  [38, 1.3, 5.2, 3.1],
  [45, 1, 6.2, 0.6],
  [52, 1.2, 5.8, 2.7],
  [58, 0.9, 6.8, 4.4],
];

/** Árbol de Navidad con nieve cayendo; ocupa el lugar del logo del condominio. */
export function ArbolNavidad({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="Árbol de Navidad" className={className}>
      <defs>
        <clipPath id="nav-marco">
          <rect width="64" height="64" rx="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#nav-marco)">
        <rect width="64" height="64" fill="#132c4b" />
        <ellipse cx="32" cy="62" rx="36" ry="7" fill="#fff" />
        <rect x="29" y="50" width="6" height="8" fill="#7a5230" />
        <polygon points="32,30 11,52 53,52" fill="#1c6e45" />
        <path d="M13 51.5 Q22.5 54 32 51.5 T51 51.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        <polygon points="32,20 16,40 48,40" fill="#218052" />
        <path d="M18 39.5 Q25 42 32 39.5 T46 39.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="32,12 21,28 43,28" fill="#27935f" />
        <path d="M23 27.5 Q27.5 29.8 32 27.5 T41 27.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        <polygon points="32,5 33.23,8.3 36.76,8.45 34,10.65 34.94,14.05 32,12.1 29.06,14.05 30,10.65 27.24,8.45 30.77,8.3" fill="#e6bb55" />
        <g fill="#e6bb55">
          <circle cx="28" cy="23" r="1.7" />
          <circle cx="37" cy="34" r="1.8" />
          <circle cx="24" cy="36" r="1.6" />
          <circle cx="41" cy="46" r="1.9" />
          <circle cx="22" cy="47" r="1.7" />
        </g>
        <g fill="#fffdf7">
          <circle cx="34" cy="22" r="1.4" />
          <circle cx="30" cy="34" r="1.5" />
          <circle cx="32" cy="45" r="1.6" />
        </g>
        <g fill="#fff" opacity="0.9">
          {NIEVE.map(([x, r, dur, retraso], i) => (
            <circle key={i} cx={x} cy={-3} r={r} className="nav-nieve" style={{ animationDuration: `${dur}s`, animationDelay: `-${retraso}s` }} />
          ))}
        </g>
      </g>
    </svg>
  );
}

/** Logo del condominio; en temporada navideña se muestra el árbol en su lugar. */
export function LogoCondominio({ url, navidad, className, claseArbol }: { url: string | null | undefined; navidad: boolean; className: string; claseArbol: string }) {
  if (navidad) return <ArbolNavidad className={claseArbol} />;
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className={className} />;
}
