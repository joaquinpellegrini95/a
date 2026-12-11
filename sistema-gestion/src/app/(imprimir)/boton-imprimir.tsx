"use client";

import { useRouter } from "next/navigation";

export function BotonImprimir() {
  const router = useRouter();
  return (
    <>
      <button type="button" onClick={() => router.back()} className="rounded-lg px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-200">← Volver</button>
      <button type="button" onClick={() => window.print()} className="rounded-lg bg-marca-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-marca-700">Imprimir</button>
    </>
  );
}
