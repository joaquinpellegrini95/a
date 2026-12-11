"use client";

import { useState, useTransition } from "react";
import { aplicarAumentoAccion, previsualizarAumentoAccion, type FilaVistaPrevia } from "./actions";
import { Boton } from "@/components/ui";
import { formatoARS } from "@/lib/dinero";

interface Opcion { id: number; nombre: string }
const CAMPO = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

export function AumentoMasivo({ categorias, marcas, proveedores }: { categorias: Opcion[]; marcas: Opcion[]; proveedores: Opcion[] }) {
  const [f, setF] = useState({ categoriaId: "", marcaId: "", proveedorId: "", porcentaje: "", objetivo: "PRECIO", multiplo: "10" });
  const [vista, setVista] = useState<{ clave: string; total: number; cambian: number; filas: FilaVistaPrevia[] } | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();
  const payload = () => ({ categoriaId: f.categoriaId ? Number(f.categoriaId) : null, marcaId: f.marcaId ? Number(f.marcaId) : null, proveedorId: f.proveedorId ? Number(f.proveedorId) : null, porcentaje: f.porcentaje, objetivo: f.objetivo, multiplo: f.multiplo });
  const clave = JSON.stringify(payload());
  const vigente = vista?.clave === clave;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF((p) => ({ ...p, [k]: e.target.value })); setHecho(null); };
  const sinFiltro = !f.categoriaId && !f.marcaId && !f.proveedorId;

  function previsualizar() {
    setError(null);
    setHecho(null);
    empezar(async () => {
      const r = await previsualizarAumentoAccion(payload());
      if (r.ok) setVista({ clave, ...r.datos });
      else {
        setVista(null);
        setError(r.mensaje);
      }
    });
  }
  function aplicar() {
    if (sinFiltro && !confirm("No elegiste ningún filtro: se van a modificar TODOS los productos. ¿Seguro?")) return;
    setError(null);
    empezar(async () => {
      const r = await aplicarAumentoAccion(payload());
      if (r.ok) {
        setHecho(`Listo: se actualizaron ${r.datos.productos} productos.`);
        setVista(null);
      } else setError(r.mensaje);
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
        <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Categoría</span><select value={f.categoriaId} onChange={set("categoriaId")} className={CAMPO}><option value="">Todas</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
        <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Marca</span><select value={f.marcaId} onChange={set("marcaId")} className={CAMPO}><option value="">Todas</option>{marcas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
        <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Proveedor</span><select value={f.proveedorId} onChange={set("proveedorId")} className={CAMPO}><option value="">Todos</option>{proveedores.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
        <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Aumento (%)</span><input value={f.porcentaje} onChange={set("porcentaje")} inputMode="decimal" placeholder="Ej.: 10  (negativo para bajar)" aria-label="Porcentaje" className={CAMPO} /></label>
        <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Qué se actualiza</span>
          <select value={f.objetivo} onChange={set("objetivo")} className={CAMPO}><option value="PRECIO">Solo el precio de venta</option><option value="COSTO">Solo el costo</option><option value="AMBOS">Costo y precio de venta</option></select></label>
        <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Redondear precios a múltiplo de ($)</span><input value={f.multiplo} onChange={set("multiplo")} inputMode="decimal" className={CAMPO} /></label>
        <div className="sm:col-span-3"><Boton onClick={previsualizar} disabled={pendiente || f.porcentaje.trim() === ""}>{pendiente && !vista ? "Calculando…" : "Ver vista previa"}</Boton></div>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {hecho && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">{hecho}</p>}

      {vista && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm"><b>{vista.total}</b> productos coinciden; <b>{vista.cambian}</b> cambian. {vista.total > vista.filas.length && `Se muestran los primeros ${vista.filas.length}.`}</p>
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-2 py-1.5">Producto</th><th className="px-2 text-right">Costo antes</th><th className="px-2 text-right">Costo después</th><th className="px-2 text-right">Precio antes</th><th className="px-2 text-right">Precio después</th></tr></thead>
              <tbody>
                {vista.filas.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="px-2 py-1.5">{r.nombre}</td>
                    <td className="px-2 text-right">{formatoARS(r.costoAntes)}</td>
                    <td className={`px-2 text-right ${r.costoAntes !== r.costoDespues ? "font-semibold" : "text-slate-400"}`}>{formatoARS(r.costoDespues)}</td>
                    <td className="px-2 text-right">{r.precioAntes ? formatoARS(r.precioAntes) : "—"}</td>
                    <td className={`px-2 text-right ${r.precioAntes !== r.precioDespues ? "font-semibold" : "text-slate-400"}`}>{r.precioDespues ? formatoARS(r.precioDespues) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!vigente && <p className="text-sm text-amber-700">Cambiaste los datos: volvé a ver la vista previa para poder confirmar.</p>}
          <Boton variante="primario" onClick={aplicar} disabled={pendiente || !vigente || vista.cambian === 0}>{pendiente ? "Aplicando…" : `Confirmar y aplicar a ${vista.cambian} productos`}</Boton>
        </div>
      )}
    </div>
  );
}
