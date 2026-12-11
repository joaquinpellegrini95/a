"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { anularVentaAccion, devolverAccion } from "../actions";
import { Boton } from "@/components/ui";
import { formatoCantidad } from "@/lib/dinero";

const CAMPO = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm";

export function AnularVenta({ ventaId }: { ventaId: number }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();
  if (!abierto) return <Boton variante="peligro" onClick={() => setAbierto(true)}>Anular venta</Boton>;
  return (
    <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
      <p className="text-sm text-red-900">Se devuelve el stock y se reintegra el dinero desde tu caja abierta. No se puede deshacer.</p>
      <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo de la anulación" className={CAMPO} aria-label="Motivo de la anulación" />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Boton
          variante="peligro"
          disabled={pendiente}
          onClick={() =>
            empezar(async () => {
              const r = await anularVentaAccion(ventaId, motivo);
              if (r.ok) router.refresh();
              else setError(r.mensaje);
            })
          }
        >
          {pendiente ? "Anulando…" : "Confirmar anulación"}
        </Boton>
        <Boton variante="secundario" onClick={() => setAbierto(false)}>Cancelar</Boton>
      </div>
    </div>
  );
}

export interface ItemDevolvible {
  id: number;
  descripcion: string;
  pendiente: string; // cantidad que todavía se puede devolver
}

export function DevolverItems({ ventaId, items, medios }: { ventaId: number; items: ItemDevolvible[]; medios: { id: number; nombre: string }[] }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [cant, setCant] = useState<Record<number, string>>({});
  const [medioId, setMedioId] = useState(medios[0]?.id ?? 0);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();
  if (items.length === 0) return null;
  if (!abierto) return <Boton variante="secundario" onClick={() => setAbierto(true)}>Devolver productos</Boton>;
  return (
    <div className="space-y-3 rounded-lg border border-slate-300 bg-white p-3">
      <p className="text-sm font-medium">¿Qué se devuelve?</p>
      {items.map((it) => (
        <label key={it.id} className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate">{it.descripcion} <span className="text-slate-500">(hasta {formatoCantidad(it.pendiente)})</span></span>
          <input value={cant[it.id] ?? ""} onChange={(e) => setCant((c) => ({ ...c, [it.id]: e.target.value }))} inputMode="decimal" placeholder="0" aria-label={`Cantidad a devolver de ${it.descripcion}`} className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-right" />
        </label>
      ))}
      <label className="block text-sm">Devolver el dinero por
        <select value={medioId} onChange={(e) => setMedioId(Number(e.target.value))} className={CAMPO + " mt-1"}>
          {medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </select>
      </label>
      <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo" className={CAMPO} aria-label="Motivo de la devolución" />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Boton
          disabled={pendiente}
          onClick={() =>
            empezar(async () => {
              const r = await devolverAccion({
                ventaId,
                medioPagoId: medioId,
                motivo,
                items: Object.entries(cant).filter(([, v]) => v.trim() !== "").map(([id, v]) => ({ ventaItemId: Number(id), cantidad: v.replace(",", ".") })),
              });
              if (r.ok) {
                setAbierto(false);
                setCant({});
                setMotivo("");
                router.refresh();
              } else setError(r.mensaje);
            })
          }
        >
          {pendiente ? "Registrando…" : "Registrar devolución"}
        </Boton>
        <Boton variante="secundario" onClick={() => setAbierto(false)}>Cancelar</Boton>
      </div>
    </div>
  );
}
