import { db } from "@/lib/db";

/** Opciones para los selectores del formulario de producto. */
export async function opcionesFormulario() {
  const [categorias, marcas, proveedores, listas] = await Promise.all([
    db.categoria.findMany({ where: { activo: true }, orderBy: { nombre: "asc" } }),
    db.marca.findMany({ where: { activo: true }, orderBy: { nombre: "asc" } }),
    db.proveedor.findMany({ where: { activo: true }, orderBy: { razonSocial: "asc" } }),
    db.listaPrecio.findMany({ where: { activo: true }, orderBy: [{ esGeneral: "desc" }, { nombre: "asc" }] }),
  ]);
  return {
    categorias: categorias.map((c) => ({ id: c.id, nombre: c.nombre })),
    marcas: marcas.map((m) => ({ id: m.id, nombre: m.nombre })),
    proveedores: proveedores.map((p) => ({ id: p.id, nombre: p.razonSocial })),
    listas: listas.map((l) => ({ id: l.id, nombre: l.nombre, tipo: l.tipo, margen: l.margen.toString(), esGeneral: l.esGeneral })),
  };
}
