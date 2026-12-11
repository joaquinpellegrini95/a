"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { buscarProductosCompra, type ProductoCompra } from "../../compras/actions";
import { ajustarStockAccion } from "./actions";
import { BotonEnviar, Campo, Formulario, Input, Select } from "@/components/ui";
import { formatoCantidad } from "@/lib/dinero";
import { MOTIVOS_AJUSTE } from "@/lib/ajustes-stock-motivos";

export function AjusteStock({ inicial }: { inicial?: ProductoCompra }) {
  const [producto, setProducto] = useState<ProductoCompra | null>(inicial ?? null);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<ProductoCompra[]>([]);
  const n = useRef(0);
  useEffect(() => {
    const t = q.trim();
    if (!t) return setRes([]);
    const k = ++n.current;
    const h = setTimeout(async () => {
      const r = await buscarProductosCompra(t);
      if (k === n.current) setRes(r);
    }, 120);
    return () => clearTimeout(h);
  }, [q]);

  return (
    <div className="space-y-4">
      {!producto ? (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Buscar el producto a ajustar…" aria-label="Buscar producto" className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 shadow-sm" />
          {q.trim() && (
            <ul className="absolute z-20 mt-1 w-full overflow-auto rounded-xl border border-slate-200 bg-white shadow-lg">
              {res.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">No hay productos con ese nombre.</li>}
              {res.map((p) => (
                <li key={p.id}><button type="button" className="flex w-full justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50" onClick={() => { setProducto(p); setQ(""); setRes([]); }}><span className="truncate font-medium">{p.nombre}</span><span className="shrink-0 text-xs text-slate-500">stock {formatoCantidad(p.stock)}</span></button></li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div><p className="font-semibold">{producto.nombre}</p><p className="text-sm text-slate-600">Stock actual: <b>{formatoCantidad(producto.stock)}</b></p></div>
          <button type="button" onClick={() => setProducto(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">Cambiar</button>
        </div>
      )}

      {producto && (
        <Formulario accion={ajustarStockAccion} alExito="reiniciar" className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
          <input type="hidden" name="productoId" value={producto.id} />
          <Campo etiqueta="¿Qué querés hacer?" nombre="modo">
            <Select name="modo" defaultValue="RESTAR">
              <option value="RESTAR">Sacar mercadería (rotura, pérdida…)</option>
              <option value="SUMAR">Agregar mercadería</option>
              <option value="FIJAR">Cargar lo que conté (corrige al número real)</option>
            </Select>
          </Campo>
          <Campo etiqueta="Cantidad" nombre="cantidad" ayuda="Con «lo que conté», poné el stock real que hay en el estante."><Input name="cantidad" inputMode="decimal" /></Campo>
          <Campo etiqueta="Motivo" nombre="motivo"><Select name="motivo" defaultValue="Conteo de inventario">{MOTIVOS_AJUSTE.map((m) => <option key={m}>{m}</option>)}</Select></Campo>
          <Campo etiqueta="Detalle (obligatorio con «Otro»)" nombre="detalle"><Input name="detalle" /></Campo>
          <div className="sm:col-span-2"><BotonEnviar>Registrar ajuste</BotonEnviar></div>
        </Formulario>
      )}
    </div>
  );
}
