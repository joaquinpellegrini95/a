import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { EncabezadoPagina, EnlaceBoton } from "@/components/ui";
import { AumentoMasivo } from "./aumento-masivo";

export const metadata = { title: "Actualizar precios" };

export default async function PaginaPrecios() {
  await requerirPermisoPagina("editarProductos");
  const [categorias, marcas, proveedores] = await Promise.all([
    db.categoria.findMany({ where: { activo: true }, orderBy: { nombre: "asc" } }),
    db.marca.findMany({ where: { activo: true }, orderBy: { nombre: "asc" } }),
    db.proveedor.findMany({ where: { activo: true }, orderBy: { razonSocial: "asc" } }),
  ]);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <EncabezadoPagina titulo="Actualizar precios en bloque" descripcion="Subí (o bajá) un porcentaje a muchos productos a la vez. Primero ves cómo quedan; recién después se aplica." acciones={<EnlaceBoton href="/productos">← Productos</EnlaceBoton>} />
      <AumentoMasivo categorias={categorias.map((c) => ({ id: c.id, nombre: c.nombre }))} marcas={marcas.map((c) => ({ id: c.id, nombre: c.nombre }))} proveedores={proveedores.map((c) => ({ id: c.id, nombre: c.razonSocial }))} />
    </div>
  );
}
