import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { BotonEnviar, Campo, Casilla, EncabezadoPagina, EnlaceBoton, Formulario, Input, Insignia, Tarjeta } from "@/components/ui";
import { guardarCatalogo } from "./actions";

export const metadata = { title: "Categorías y marcas" };

function Bloque({ tipo, titulo, items }: { tipo: "categoria" | "marca"; titulo: string; items: { id: number; nombre: string; activo: boolean }[] }) {
  return (
    <Tarjeta titulo={titulo}>
      <Formulario accion={guardarCatalogo} alExito="reiniciar" className="mb-4 flex items-end gap-2">
        <input type="hidden" name="tipo" value={tipo} />
        <Campo etiqueta="Agregar" nombre="nombre" className="flex-1"><Input name="nombre" required placeholder="Nombre" /></Campo>
        <BotonEnviar>Agregar</BotonEnviar>
      </Formulario>
      <ul className="divide-y divide-slate-100">
        {items.length === 0 && <li className="py-3 text-sm text-slate-500">Todavía no hay ninguna.</li>}
        {items.map((it) => (
          <li key={it.id} className="py-2">
            <Formulario accion={guardarCatalogo} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="tipo" value={tipo} />
              <input type="hidden" name="id" value={it.id} />
              <Input name="nombre" defaultValue={it.nombre} className="min-w-0 flex-1" aria-label="Nombre" />
              <Casilla nombre="activo" etiqueta="Activa" defaultChecked={it.activo} />
              <BotonEnviar variante="secundario">Guardar</BotonEnviar>
              {!it.activo && <Insignia tono="rojo">Inactiva</Insignia>}
            </Formulario>
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}

export default async function PaginaCategorias() {
  await requerirPermisoPagina("editarProductos");
  const [categorias, marcas] = await Promise.all([db.categoria.findMany({ orderBy: { nombre: "asc" } }), db.marca.findMany({ orderBy: { nombre: "asc" } })]);
  return (
    <>
      <EncabezadoPagina titulo="Categorías y marcas" acciones={<EnlaceBoton href="/productos">← Productos</EnlaceBoton>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Bloque tipo="categoria" titulo="Categorías" items={categorias} />
        <Bloque tipo="marca" titulo="Marcas" items={marcas} />
      </div>
    </>
  );
}
