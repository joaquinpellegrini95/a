"use client";

import { useState } from "react";
import { BotonEnviar, Campo, Formulario, Input, Select, Textarea } from "@/components/ui";
import { guardarProducto } from "./actions";
import { formatoARS } from "@/lib/dinero";

export interface DatosProducto {
  id?: number;
  codigo: string;
  nombre: string;
  categoriaId: number | null;
  marcaId: number | null;
  proveedorId: number | null;
  unidad: string;
  alicuotaIva: string;
  costo: string;
  stockMinimo: string;
  stockActual?: string;
  fotoUrl: string;
  codigosBarra: string[];
  precios: Record<number, { precio: string; fijo: boolean }>;
}

export interface ListaForm {
  id: number;
  nombre: string;
  tipo: "MARGEN" | "FIJO";
  margen: string;
  esGeneral: boolean;
}

interface Opcion { id: number; nombre: string }

function FilaPrecio({ lista, inicial, costo, verCostos }: { lista: ListaForm; inicial?: { precio: string; fijo: boolean }; costo: number; verCostos: boolean }) {
  const esMargen = lista.tipo === "MARGEN";
  const [auto, setAuto] = useState(esMargen ? (inicial ? !inicial.fijo : true) : false);
  const calculado = esMargen ? costo * (1 + Number(lista.margen) / 100) : null;
  return (
    <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <div>
        <p className="text-sm font-medium text-slate-700">{lista.nombre}</p>
        <p className="text-xs text-slate-500">{esMargen ? `Costo + ${lista.margen}%` : "Precio fijo"} · IVA incluido</p>
      </div>
      <Campo etiqueta="Precio" nombre={`precio_${lista.id}`}>
        {auto ? (
          <Input disabled value={calculado !== null && verCostos ? formatoARS(calculado) : inicial ? formatoARS(inicial.precio) : "Automático"} readOnly />
        ) : (
          <Input name={`precio_${lista.id}`} defaultValue={inicial?.precio ?? ""} inputMode="decimal" placeholder="0,00" />
        )}
      </Campo>
      {esMargen && (
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name={`auto_${lista.id}`} checked={auto} onChange={(e) => setAuto(e.target.checked)} className="h-4 w-4" />
          Calcular con margen
        </label>
      )}
    </div>
  );
}

export function FormularioProducto({
  producto,
  categorias,
  marcas,
  proveedores,
  listas,
}: {
  producto?: DatosProducto;
  categorias: Opcion[];
  marcas: Opcion[];
  proveedores: Opcion[];
  listas: ListaForm[];
}) {
  const [costo, setCosto] = useState(producto?.costo ?? "0");
  const costoNum = Number(String(costo).replace(/\./g, "").replace(",", ".")) || 0;
  const nuevo = !producto?.id;

  return (
    <Formulario accion={guardarProducto} className="space-y-6">
      {producto?.id && <input type="hidden" name="id" value={producto.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Campo etiqueta="Código interno" nombre="codigo" ayuda={nuevo ? "Dejalo vacío para asignar uno automático." : undefined}>
          <Input name="codigo" defaultValue={producto?.codigo} />
        </Campo>
        <Campo etiqueta="Nombre" nombre="nombre" className="sm:col-span-1 lg:col-span-2">
          <Input name="nombre" defaultValue={producto?.nombre} required />
        </Campo>
        <Campo etiqueta="Categoría" nombre="categoriaId">
          <Select name="categoriaId" defaultValue={producto?.categoriaId ?? ""}>
            <option value="">Sin categoría</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Select>
        </Campo>
        <Campo etiqueta="Marca" nombre="marcaId">
          <Select name="marcaId" defaultValue={producto?.marcaId ?? ""}>
            <option value="">Sin marca</option>
            {marcas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </Select>
        </Campo>
        <Campo etiqueta="Proveedor habitual" nombre="proveedorId">
          <Select name="proveedorId" defaultValue={producto?.proveedorId ?? ""}>
            <option value="">Sin proveedor</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </Select>
        </Campo>
        <Campo etiqueta="Unidad" nombre="unidad">
          <Select name="unidad" defaultValue={producto?.unidad ?? "UNIDAD"}>
            <option value="UNIDAD">Unidad</option>
            <option value="KG">Kilogramo (kg)</option>
            <option value="METRO">Metro</option>
            <option value="LITRO">Litro</option>
          </Select>
        </Campo>
        <Campo etiqueta="Alícuota de IVA" nombre="alicuotaIva">
          <Select name="alicuotaIva" defaultValue={producto?.alicuotaIva ?? "21"}>
            <option value="0">0%</option>
            <option value="10.5">10,5%</option>
            <option value="21">21%</option>
            <option value="27">27%</option>
          </Select>
        </Campo>
        <Campo etiqueta="Stock mínimo" nombre="stockMinimo">
          <Input name="stockMinimo" defaultValue={producto?.stockMinimo ?? "0"} inputMode="decimal" />
        </Campo>
        {nuevo ? (
          <Campo etiqueta="Stock inicial" nombre="stockInicial" ayuda="Después se modifica con ajustes o compras.">
            <Input name="stockInicial" defaultValue="0" inputMode="decimal" />
          </Campo>
        ) : (
          <Campo etiqueta="Stock actual" ayuda="Se modifica con ventas, compras y ajustes.">
            <Input value={producto?.stockActual} readOnly disabled />
          </Campo>
        )}
        <Campo etiqueta="Costo (IVA incluido)" nombre="costo">
          <Input name="costo" defaultValue={producto?.costo ?? "0"} inputMode="decimal" onChange={(e) => setCosto(e.target.value)} />
        </Campo>
        <Campo etiqueta="Foto (URL, opcional)" nombre="fotoUrl" className="sm:col-span-2">
          <Input name="fotoUrl" type="url" defaultValue={producto?.fotoUrl} placeholder="https://…" />
        </Campo>
      </div>

      <Campo etiqueta="Códigos de barras" nombre="codigosBarra" ayuda="Uno por línea. Un producto puede tener varios. Podés cargarlos con el lector USB.">
        <Textarea name="codigosBarra" rows={3} defaultValue={producto?.codigosBarra.join("\n")} className="font-mono" />
      </Campo>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="font-semibold text-slate-900">Precios de venta</h3>
        {listas.map((l) => (
          <FilaPrecio key={l.id} lista={l} inicial={producto?.precios[l.id]} costo={costoNum} verCostos />
        ))}
      </div>

      <BotonEnviar>{nuevo ? "Crear producto" : "Guardar cambios"}</BotonEnviar>
    </Formulario>
  );
}
