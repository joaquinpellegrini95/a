import { db } from "@/lib/db";
import { BotonEnviar, Campo, Casilla, EncabezadoPagina, Formulario, Input, Insignia, Select, Tarjeta } from "@/components/ui";
import { guardarListaPrecios } from "./actions";

export const metadata = { title: "Listas de precios" };

export default async function PaginaListas() {
  const listas = await db.listaPrecio.findMany({ orderBy: [{ esGeneral: "desc" }, { nombre: "asc" }] });
  return (
    <>
      <EncabezadoPagina
        titulo="Listas de precios"
        descripcion="Una lista de tipo «Margen» calcula el precio como costo + margen %. Una lista «Fija» usa el precio que cargues en cada producto. Los precios incluyen IVA. Al cambiar un margen se recalculan los precios automáticos (no los cargados a mano)."
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-3">
          {listas.map((l) => (
            <Tarjeta key={l.id}>
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{l.nombre}</span>
                  <span className="flex items-center gap-2">
                    {l.esGeneral && <Insignia tono="azul">General</Insignia>}
                    <Insignia>{l.tipo === "MARGEN" ? `Costo + ${l.margen.toString()}%` : "Precio fijo"}</Insignia>
                    {!l.activo && <Insignia tono="rojo">Inactiva</Insignia>}
                  </span>
                </summary>
                <Formulario accion={guardarListaPrecios} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                  <input type="hidden" name="id" value={l.id} />
                  <Campo etiqueta="Nombre" nombre="nombre"><Input name="nombre" defaultValue={l.nombre} required /></Campo>
                  <Campo etiqueta="Tipo" nombre="tipo">
                    <Select name="tipo" defaultValue={l.tipo}>
                      <option value="MARGEN">Margen % sobre el costo</option>
                      <option value="FIJO">Precio fijo por producto</option>
                    </Select>
                  </Campo>
                  <Campo etiqueta="Margen sobre el costo (%)" nombre="margen"><Input name="margen" defaultValue={l.margen.toString()} inputMode="decimal" /></Campo>
                  <div className="self-end"><Casilla nombre="activo" etiqueta="Activa" defaultChecked={l.activo} /></div>
                  <div><BotonEnviar>Guardar</BotonEnviar></div>
                </Formulario>
              </details>
            </Tarjeta>
          ))}
        </div>
        <Tarjeta titulo="Nueva lista" className="h-fit">
          <Formulario accion={guardarListaPrecios} alExito="reiniciar" className="space-y-3">
            <Campo etiqueta="Nombre" nombre="nombre" ayuda="Ej: Mayorista, Efectivo"><Input name="nombre" required /></Campo>
            <Campo etiqueta="Tipo" nombre="tipo">
              <Select name="tipo" defaultValue="MARGEN">
                <option value="MARGEN">Margen % sobre el costo</option>
                <option value="FIJO">Precio fijo por producto</option>
              </Select>
            </Campo>
            <Campo etiqueta="Margen sobre el costo (%)" nombre="margen"><Input name="margen" defaultValue="30" inputMode="decimal" /></Campo>
            <BotonEnviar>Crear lista</BotonEnviar>
          </Formulario>
        </Tarjeta>
      </div>
    </>
  );
}
