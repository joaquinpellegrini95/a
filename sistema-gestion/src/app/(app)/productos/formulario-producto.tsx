"use client";

import { useState, useTransition } from "react";
import { Boton, BotonEnviar, Campo, Formulario, Input, Select, Textarea } from "@/components/ui";
import { crearRapido, guardarProducto } from "./actions";
import { formatoARS, parsearNumero } from "@/lib/dinero";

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

const aNumero = (t: string): number => {
  const n = parsearNumero(t.trim() === "" ? "0" : t);
  return n ? n.toNumber() : 0;
};
const aTexto = (n: number) => (Math.round(n * 100) / 100).toFixed(2).replace(".", ",");

/** Precio de venta y margen % enlazados: al cambiar uno se recalcula el otro (el margen es sobre el costo). */
function PrecioYMargen({ lista, inicial, costo }: { lista: ListaForm; inicial?: { precio: string; fijo: boolean }; costo: number }) {
  const [precio, setPrecio] = useState(inicial ? aTexto(Number(inicial.precio)) : "");
  const [margen, setMargen] = useState(inicial && costo > 0 ? aTexto((Number(inicial.precio) / costo - 1) * 100) : "");
  const [ultimo, setUltimo] = useState<"precio" | "margen">(inicial ? "precio" : "margen");

  // Si cambia el costo: si la última cosa que tocó fue el margen, el precio acompaña; si fue el precio, se recalcula el margen.
  const [costoPrev, setCostoPrev] = useState(costo);
  if (costo !== costoPrev) {
    setCostoPrev(costo);
    if (ultimo === "margen" && margen !== "") setPrecio(costo > 0 ? aTexto(costo * (1 + aNumero(margen) / 100)) : precio);
    else if (precio !== "") setMargen(costo > 0 ? aTexto((aNumero(precio) / costo - 1) * 100) : "");
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Precio de venta ($, IVA incluido)" nombre={`precio_${lista.id}`}>
        <Input
          name={`precio_${lista.id}`}
          value={precio}
          inputMode="decimal"
          placeholder="0,00"
          onChange={(e) => {
            setPrecio(e.target.value);
            setUltimo("precio");
            setMargen(costo > 0 && e.target.value.trim() !== "" ? aTexto((aNumero(e.target.value) / costo - 1) * 100) : "");
          }}
        />
      </Campo>
      <Campo etiqueta="Ganancia sobre el costo (%)" ayuda={costo > 0 ? "Elegí el porcentaje que quieras: el precio se calcula solo." : "Cargá primero el costo para usar el porcentaje."}>
        <Input
          value={margen}
          inputMode="decimal"
          placeholder="Ej.: 40"
          disabled={costo <= 0}
          onChange={(e) => {
            setMargen(e.target.value);
            setUltimo("margen");
            if (e.target.value.trim() !== "" && costo > 0) setPrecio(aTexto(costo * (1 + aNumero(e.target.value) / 100)));
          }}
        />
      </Campo>
    </div>
  );
}

/** Selector con alta rápida: si falta la categoría o la marca, se crea sin salir del formulario. */
function SelectorConAlta({ tipo, etiqueta, nombre, opciones, inicial, vacio, autoFocus }: { tipo: "categoria" | "marca"; etiqueta: string; nombre: string; opciones: Opcion[]; inicial: number | null | undefined; vacio: string; autoFocus?: boolean }) {
  const [lista, setLista] = useState(opciones);
  const [valor, setValor] = useState(String(inicial ?? ""));
  const [creando, setCreando] = useState(false);
  const [nuevo, setNuevo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();

  function crear() {
    empezar(async () => {
      const r = await crearRapido(tipo, nuevo);
      if (r.ok) {
        setLista((l) => (l.some((o) => o.id === r.id) ? l : [...l, { id: r.id, nombre: r.nombre }].sort((a, b) => a.nombre.localeCompare(b.nombre))));
        setValor(String(r.id));
        setCreando(false);
        setNuevo("");
        setError(null);
      } else setError(r.mensaje);
    });
  }

  return (
    <Campo etiqueta={etiqueta} nombre={nombre}>
      <Select name={nombre} value={valor} onChange={(e) => (e.target.value === "__nueva" ? setCreando(true) : setValor(e.target.value))} autoFocus={autoFocus}>
        <option value="">{vacio}</option>
        {lista.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
        <option value="__nueva">+ Crear nueva…</option>
      </Select>
      {creando && (
        <div className="mt-2 flex gap-2">
          <Input
            value={nuevo}
            onChange={(e) => setNuevo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                crear();
              }
            }}
            placeholder={`Nombre de la ${tipo}`}
            autoFocus
            aria-label={`Nombre de la nueva ${tipo}`}
          />
          <Boton type="button" onClick={crear} disabled={pendiente || !nuevo.trim()}>{pendiente ? "…" : "Agregar"}</Boton>
          <Boton type="button" variante="secundario" onClick={() => { setCreando(false); setNuevo(""); setError(null); }}>Cancelar</Boton>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </Campo>
  );
}

function CamposProducto({ producto, categorias, marcas, proveedores, listas }: { producto?: DatosProducto; categorias: Opcion[]; marcas: Opcion[]; proveedores: Opcion[]; listas: ListaForm[] }) {
  const [costo, setCosto] = useState(producto?.costo && Number(producto.costo) > 0 ? aTexto(Number(producto.costo)) : "");
  const costoNum = aNumero(costo);
  const nuevo = !producto?.id;

  return (
    <>
      {producto?.id && <input type="hidden" name="id" value={producto.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Campo etiqueta="Nombre" nombre="nombre" className="sm:col-span-2 lg:col-span-2">
          <Input name="nombre" defaultValue={producto?.nombre} required autoFocus={nuevo} />
        </Campo>
        <Campo etiqueta="Código interno" nombre="codigo" ayuda={nuevo ? "Dejalo vacío para asignar uno automático." : undefined}>
          <Input name="codigo" defaultValue={producto?.codigo} />
        </Campo>
        <SelectorConAlta tipo="categoria" etiqueta="Categoría" nombre="categoriaId" opciones={categorias} inicial={producto?.categoriaId} vacio="Sin categoría" />
        <SelectorConAlta tipo="marca" etiqueta="Marca" nombre="marcaId" opciones={marcas} inicial={producto?.marcaId} vacio="Sin marca" />
        <Campo etiqueta="Proveedor habitual" nombre="proveedorId">
          <Select name="proveedorId" defaultValue={producto?.proveedorId ?? ""}>
            <option value="">Sin proveedor</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </Select>
        </Campo>
        <Campo etiqueta="Se vende por" nombre="unidad">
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
        <Campo etiqueta="Stock mínimo" nombre="stockMinimo" ayuda="Avisa en el inicio cuando queda menos que esto.">
          <Input name="stockMinimo" defaultValue={producto?.stockMinimo ?? "0"} inputMode="decimal" />
        </Campo>
        {nuevo ? (
          <Campo etiqueta="Stock inicial (lo que tenés hoy)" nombre="stockInicial" ayuda="Después se modifica con compras y ajustes.">
            <Input name="stockInicial" defaultValue="0" inputMode="decimal" />
          </Campo>
        ) : (
          <Campo etiqueta="Stock actual" ayuda="Se modifica con ventas, compras y ajustes.">
            <Input value={producto?.stockActual} readOnly disabled />
          </Campo>
        )}
        <Campo etiqueta="Foto (URL, opcional)" nombre="fotoUrl" className="sm:col-span-2">
          <Input name="fotoUrl" type="url" defaultValue={producto?.fotoUrl} placeholder="https://…" />
        </Campo>
      </div>

      <Campo etiqueta="Códigos de barras (opcional)" nombre="codigosBarra" ayuda="Uno por línea. Solo si algún día usás lector.">
        <Textarea name="codigosBarra" rows={2} defaultValue={producto?.codigosBarra.join("\n")} className="font-mono" />
      </Campo>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="font-semibold text-slate-900">Costo y precio de venta</h3>
        <Campo etiqueta="Costo: lo que te cuesta a vos (IVA incluido)" nombre="costo">
          <Input name="costo" value={costo} placeholder="0,00" inputMode="decimal" onChange={(e) => setCosto(e.target.value)} />
        </Campo>
        {listas.map((l) =>
          l.tipo === "FIJO" && l.esGeneral ? (
            <PrecioYMargen key={l.id} lista={l} inicial={producto?.precios[l.id]} costo={costoNum} />
          ) : (
            <FilaPrecio key={l.id} lista={l} inicial={producto?.precios[l.id]} costo={costoNum} verCostos />
          ),
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <BotonEnviar>{nuevo ? "Crear producto" : "Guardar cambios"}</BotonEnviar>
        {nuevo && <BotonEnviar variante="secundario" name="despues" value="otro">Guardar y cargar otro</BotonEnviar>}
      </div>
    </>
  );
}

export function FormularioProducto(props: { producto?: DatosProducto; categorias: Opcion[]; marcas: Opcion[]; proveedores: Opcion[]; listas: ListaForm[] }) {
  return (
    <Formulario accion={guardarProducto} alExito={props.producto?.id ? undefined : "reiniciar"} className="space-y-6">
      <CamposProducto {...props} />
    </Formulario>
  );
}
