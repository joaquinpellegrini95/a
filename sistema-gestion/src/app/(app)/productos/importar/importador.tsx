"use client";

import { startTransition, useActionState, useState } from "react";
import { Boton, Casilla, EnlaceBoton, Insignia, Mensaje, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { confirmarImportacion, previsualizarImportacion, type EstadoImportacion } from "../actions";

export function Importador() {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [actualizarStock, setActualizarStock] = useState(false);
  const [prev, previsualizar, cargandoPrev] = useActionState<EstadoImportacion, FormData>(previsualizarImportacion, {});
  const [conf, confirmar, cargandoConf] = useActionState<EstadoImportacion, FormData>(confirmarImportacion, {});
  const vista = prev.vista;

  /** Envía con onSubmit para que React no vacíe el selector de archivo ni la casilla después de enviar. */
  function conArchivo(fn: (fd: FormData) => void) {
    return (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      if (archivo) fd.set("archivo", archivo);
      startTransition(() => fn(fd));
    };
  }

  if (conf.resultado) {
    const r = conf.resultado;
    return (
      <Tarjeta titulo="Importación terminada">
        <p className="text-sm">Se crearon <b>{r.creados}</b> productos y se actualizaron <b>{r.actualizados}</b>.{r.omitidosPorError > 0 && <> Se omitieron <b>{r.omitidosPorError}</b> filas con errores.</>}</p>
        <div className="mt-4 flex gap-2"><EnlaceBoton href="/productos" variante="primario">Ver productos</EnlaceBoton></div>
      </Tarjeta>
    );
  }

  return (
    <div className="space-y-4">
      <Tarjeta titulo="1. Elegí el archivo">
        <form onSubmit={conArchivo(previsualizar)} className="space-y-3">
          <input
            type="file"
            accept=".xlsx,.csv,.txt"
            onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
            className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:text-sm file:font-medium hover:file:bg-slate-200"
          />
          <p className="text-xs text-slate-500">
            Lo más fácil: descargá la <a href="/Planilla-para-cargar-productos.xlsx" className="font-medium text-marca-700 hover:underline">planilla lista para completar</a> (trae instrucciones y un ejemplo). Solo el nombre es obligatorio; hasta 500 productos por archivo.
            También se entienden otras columnas: codigo, nombre, codigos_barras, categoria, marca, proveedor, unidad, iva, costo, precio, stock, stock_minimo.
          </p>
          <Boton type="submit" disabled={!archivo || cargandoPrev}>{cargandoPrev ? "Leyendo…" : "Ver vista previa"}</Boton>
        </form>
        {!vista && <div className="mt-3"><Mensaje estado={prev} /></div>}
      </Tarjeta>

      {vista && (
        <Tarjeta titulo="2. Revisá y confirmá">
          <div className="flex flex-wrap gap-2 text-sm">
            <Insignia tono="verde">{vista.nuevos} nuevos</Insignia>
            <Insignia tono="azul">{vista.actualizados} se actualizan</Insignia>
            {vista.errores.length > 0 && <Insignia tono="rojo">{vista.errores.length} errores</Insignia>}
          </div>
          {(vista.categoriasNuevas.length > 0 || vista.marcasNuevas.length > 0 || vista.proveedoresNuevos.length > 0) && (
            <p className="mt-3 text-sm text-slate-600">
              Se van a crear: {vista.categoriasNuevas.length} categorías, {vista.marcasNuevas.length} marcas y {vista.proveedoresNuevos.length} proveedores.
            </p>
          )}
          {vista.columnasIgnoradas.length > 0 && <p className="mt-2 text-sm text-amber-700">Columnas ignoradas: {vista.columnasIgnoradas.join(", ")}.</p>}

          {vista.muestra.length > 0 && (
            <Tabla className="mt-4">
              <thead><tr><Th>Fila</Th><Th>Código</Th><Th>Nombre</Th><Th>Acción</Th><Th className="text-right">Costo</Th><Th className="text-right">Precio</Th><Th className="text-right">Stock</Th></tr></thead>
              <tbody>
                {vista.muestra.map((m) => (
                  <tr key={m.fila}><Td>{m.fila}</Td><Td className="font-mono text-xs">{m.codigo}</Td><Td>{m.nombre}</Td><Td>{m.accion === "crear" ? "Crear" : "Actualizar"}</Td><Td className="text-right">{m.costo ?? "—"}</Td><Td className="text-right">{m.precio ?? "—"}</Td><Td className="text-right">{m.stock ?? "—"}</Td></tr>
                ))}
              </tbody>
            </Tabla>
          )}
          {vista.nuevos + vista.actualizados > vista.muestra.length && <p className="mt-1 text-xs text-slate-500">Se muestran las primeras {vista.muestra.length} filas válidas.</p>}

          {vista.errores.length > 0 && (
            <div className="mt-4 max-h-56 overflow-auto rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <p className="mb-1 font-semibold">Estas filas no se van a importar:</p>
              <ul className="list-disc pl-5">{vista.errores.slice(0, 200).map((e, i) => <li key={i}>Fila {e.fila}: {e.mensaje}</li>)}</ul>
            </div>
          )}

          <form onSubmit={conArchivo(confirmar)} className="mt-4 space-y-3">
            <div onChange={(e) => setActualizarStock((e.target as HTMLInputElement).checked)}>
              <Casilla nombre="actualizarStock" etiqueta="Reemplazar el stock de los productos que ya existen" ayuda="Si no lo marcás, la columna stock solo se usa para productos nuevos. Si lo marcás, se registra un ajuste de stock por la diferencia." defaultChecked={actualizarStock} />
            </div>
            <Mensaje estado={conf} />
            <Boton type="submit" disabled={cargandoConf || vista.nuevos + vista.actualizados === 0}>
              {cargandoConf ? "Importando…" : `Importar ${vista.nuevos + vista.actualizados} productos`}
            </Boton>
          </form>
        </Tarjeta>
      )}
    </div>
  );
}
