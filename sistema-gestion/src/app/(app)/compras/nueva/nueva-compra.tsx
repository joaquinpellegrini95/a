"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, Trash2 } from "lucide-react";
import { buscarProductosCompra, confirmarCompra, type ProductoCompra } from "../actions";
import { D, formatoARS, formatoNumero, parsearNumero } from "@/lib/dinero";
import { Boton } from "@/components/ui";

interface Linea extends ProductoCompra {
  cantidad: string;
  costoNuevo: string;
}

const num = (t: string) => parsearNumero(t.trim() === "" ? "0" : t) ?? D(0);
const CAMPO = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

export function NuevaCompra({ proveedores, medios, hoy }: { proveedores: { id: number; nombre: string }[]; medios: { id: number; nombre: string }[]; hoy: string }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [proveedorId, setProveedorId] = useState("");
  const [fecha, setFecha] = useState(hoy);
  const [tipo, setTipo] = useState("Factura A");
  const [numero, setNumero] = useState("");
  const [obs, setObs] = useState("");
  const [actualizar, setActualizar] = useState(true);
  const [pagar, setPagar] = useState(false);
  const [medioId, setMedioId] = useState(String(medios[0]?.id ?? ""));
  const [montoPago, setMontoPago] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<ProductoCompra[]>([]);
  const [sel, setSel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const busq = useRef<HTMLInputElement>(null);
  const ultima = useRef(0);

  useEffect(() => {
    const t = q.trim();
    if (!t) return setRes([]);
    const n = ++ultima.current;
    const h = setTimeout(async () => {
      const r = await buscarProductosCompra(t);
      if (n === ultima.current) {
        setRes(r);
        setSel(0);
      }
    }, 120);
    return () => clearTimeout(h);
  }, [q]);

  function agregar(p: ProductoCompra) {
    setLineas((prev) => (prev.some((l) => l.id === p.id) ? prev.map((l) => (l.id === p.id ? { ...l, cantidad: String(Number(l.cantidad.replace(",", ".")) + 1) } : l)) : [...prev, { ...p, cantidad: "1", costoNuevo: formatoNumero(p.costo) }]));
    setQ("");
    setRes([]);
    busq.current?.focus();
  }

  const total = useMemo(() => lineas.reduce((a, l) => a.plus(num(l.cantidad).mul(num(l.costoNuevo))), D(0)), [lineas]);

  function enviar() {
    setError(null);
    empezar(async () => {
      const r = await confirmarCompra({
        proveedorId: Number(proveedorId),
        fecha,
        tipoComprobante: tipo || null,
        numeroComprobante: numero || null,
        items: lineas.map((l) => ({ productoId: l.id, cantidad: num(l.cantidad).toString(), costoUnitario: num(l.costoNuevo).toString() })),
        actualizarCostos: actualizar,
        observaciones: obs || null,
        pago: pagar && num(montoPago).gt(0) ? { medioPagoId: Number(medioId), monto: num(montoPago).toString() } : null,
      });
      if (r.ok) router.push(`/compras/${r.datos.compraId}?nueva=1`);
      else setError(r.mensaje);
    });
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-4 pb-24 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-3">
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
          <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium text-slate-700">Proveedor</span>
            <select value={proveedorId} onChange={(e) => setProveedorId(e.target.value)} className={CAMPO} aria-label="Proveedor">
              <option value="">Elegí un proveedor…</option>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
          <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Fecha</span><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={CAMPO} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Comprobante</span>
              <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={CAMPO}><option>Factura A</option><option>Factura B</option><option>Factura C</option><option>Remito</option><option value="">Sin comprobante</option></select></label>
            <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Número</span><input value={numero} onChange={(e) => setNumero(e.target.value)} className={CAMPO} placeholder="0001-00001234" /></label>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" />
          <input
            ref={busq}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, res.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); if (res[sel]) agregar(res[sel]); }
            }}
            placeholder="Buscar producto para agregar…"
            aria-label="Buscar producto"
            autoComplete="off"
            className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 shadow-sm"
          />
          {q.trim() && (
            <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-slate-200 bg-white shadow-lg" role="listbox">
              {res.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">No hay productos con ese nombre.</li>}
              {res.map((p, i) => (
                <li key={p.id} role="option" aria-selected={i === sel}>
                  <button type="button" onClick={() => agregar(p)} onMouseEnter={() => setSel(i)} className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm ${i === sel ? "bg-marca-50" : ""}`}>
                    <span className="truncate font-medium">{p.nombre}</span>
                    <span className="shrink-0 text-xs text-slate-500">costo {formatoARS(p.costo)} · stock {p.stock}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          {lineas.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-slate-500">Buscá los productos que llegaron y cargá cantidad y costo.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lineas.map((l) => (
                <li key={l.id} className="grid grid-cols-[1fr_auto] items-center gap-2 px-3 py-3 sm:grid-cols-[1fr_6rem_8rem_7rem_auto]">
                  <div className="min-w-0"><p className="truncate font-medium">{l.nombre}</p><p className="text-xs text-slate-500">{l.codigo} · costo actual {formatoARS(l.costo)}</p></div>
                  <input value={l.cantidad} inputMode="decimal" aria-label={`Cantidad de ${l.nombre}`} onChange={(e) => setLineas((p) => p.map((x) => (x.id === l.id ? { ...x, cantidad: e.target.value } : x)))} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-right text-sm" />
                  <input value={l.costoNuevo} inputMode="decimal" aria-label={`Costo de ${l.nombre}`} onChange={(e) => setLineas((p) => p.map((x) => (x.id === l.id ? { ...x, costoNuevo: e.target.value } : x)))} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-right text-sm" />
                  <p className="text-right text-sm font-semibold">{formatoARS(num(l.cantidad).mul(num(l.costoNuevo)))}</p>
                  <button type="button" aria-label={`Quitar ${l.nombre}`} onClick={() => setLineas((p) => p.filter((x) => x.id !== l.id))} className="justify-self-end rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">Observaciones</span><input value={obs} onChange={(e) => setObs(e.target.value)} className={CAMPO} /></label>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-slate-500">Total de la compra (IVA incluido)</p>
          <p className="text-3xl font-bold">{formatoARS(total)}</p>
          <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={actualizar} onChange={(e) => setActualizar(e.target.checked)} className="mt-1 h-4 w-4" /><span>Actualizar el costo de los productos con esta compra</span></label>
          <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={pagar} onChange={(e) => { setPagar(e.target.checked); if (e.target.checked && !montoPago) setMontoPago(formatoNumero(total)); }} className="mt-1 h-4 w-4" /><span>Pagar ahora (si no, queda a pagar en la cuenta del proveedor)</span></label>
          {pagar && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <select value={medioId} onChange={(e) => setMedioId(e.target.value)} className={CAMPO} aria-label="Medio de pago">{medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
              <input value={montoPago} onChange={(e) => setMontoPago(e.target.value)} inputMode="decimal" className={CAMPO + " text-right"} aria-label="Monto a pagar" />
              <p className="col-span-2 text-xs text-slate-500">El efectivo sale de tu caja abierta.</p>
            </div>
          )}
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Boton onClick={enviar} disabled={pendiente || !proveedorId || lineas.length === 0} className="w-full py-3 text-base">{pendiente ? "Guardando…" : "Confirmar compra"}</Boton>
      </aside>
    </div>
  );
}
