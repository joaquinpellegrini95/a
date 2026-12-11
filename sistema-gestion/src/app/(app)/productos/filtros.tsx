"use client";

import { useState } from "react";
import { Boton } from "@/components/ui";
import { cn } from "@/lib/utils";

export function BotonEnviarBusqueda() {
  return <Boton type="submit">Buscar</Boton>;
}

/** En el celular los filtros están plegados; en pantallas grandes siempre se ven. */
export function FiltrosPlegables({ hayFiltros, children }: { hayFiltros: boolean; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(hayFiltros);
  return (
    <>
      <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium sm:hidden">
        {abierto ? "Ocultar filtros" : hayFiltros ? "Filtros (activos)" : "Filtros"}
      </button>
      <div className={cn(abierto ? "contents" : "hidden", "sm:contents")}>{children}</div>
    </>
  );
}
