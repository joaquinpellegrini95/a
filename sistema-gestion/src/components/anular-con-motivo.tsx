"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Boton } from "@/components/ui";

/** Botón que pide un motivo y ejecuta una acción de servidor (anulaciones). */
export function AnularConMotivo({ accion, etiqueta = "Anular", confirmar = "Confirmar anulación", aviso }: { accion: (motivo: string) => Promise<{ ok: true } | { ok: false; mensaje: string }>; etiqueta?: string; confirmar?: string; aviso?: string }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();
  if (!abierto) return <Boton variante="secundario" className="px-2 py-1 text-xs" onClick={() => setAbierto(true)}>{etiqueta}</Boton>;
  return (
    <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-2 text-left">
      {aviso && <p className="text-xs text-red-900">{aviso}</p>}
      <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo" aria-label="Motivo de la anulación" className="w-full rounded border border-slate-300 px-2 py-1 text-sm" />
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Boton
          variante="peligro"
          className="px-2 py-1 text-xs"
          disabled={pendiente}
          onClick={() =>
            empezar(async () => {
              const r = await accion(motivo);
              if (r.ok) {
                setAbierto(false);
                router.refresh();
              } else setError(r.mensaje);
            })
          }
        >
          {pendiente ? "…" : confirmar}
        </Boton>
        <Boton variante="secundario" className="px-2 py-1 text-xs" onClick={() => setAbierto(false)}>Cancelar</Boton>
      </div>
    </div>
  );
}
