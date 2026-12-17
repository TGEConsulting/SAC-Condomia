"use client";

import { useState } from "react";
import { ROLES } from "./contenido";

export function PestanasRol() {
  const [i, setI] = useState(0);
  const r = ROLES[i];
  return (
    <div>
      <div role="tablist" aria-label="Roles" className="flex flex-wrap gap-2">
        {ROLES.map((x, n) => (
          <button
            key={x.clave}
            role="tab"
            aria-selected={n === i}
            onClick={() => setI(n)}
            className={`min-h-11 border-2 border-navy px-4 font-extrabold ${n === i ? "bg-orange text-tinta-fija" : "bg-surface"}`}
          >
            {x.clave}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="mt-6 grid items-center gap-6 border-2 border-navy bg-surface p-6 md:grid-cols-2">
        <p className="text-lg">{r.texto}</p>
        <div className="border-2 border-navy bg-green p-5 text-xl font-extrabold text-tinta-fija shadow-[8px_8px_0_var(--navy)]">
          {r.tarjeta}
        </div>
      </div>
    </div>
  );
}
