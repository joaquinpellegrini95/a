import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { hoyAR } from "@/lib/fecha";
import { EncabezadoPagina } from "@/components/ui";
import { NuevaCompra } from "./nueva-compra";

export const metadata = { title: "Nueva compra" };

export default async function PaginaNuevaCompra() {
  await requerirPermisoPagina("cargarComprasAjustarStock");
  const [proveedores, medios] = await Promise.all([
    db.proveedor.findMany({ where: { activo: true }, orderBy: { razonSocial: "asc" } }),
    db.medioPago.findMany({ where: { activo: true, tipo: { not: "CUENTA_CORRIENTE" } }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] }),
  ]);
  return (
    <>
      <EncabezadoPagina titulo="Nueva compra" descripcion="Al confirmar, suma el stock y la deuda con el proveedor." />
      <NuevaCompra proveedores={proveedores.map((p) => ({ id: p.id, nombre: p.razonSocial }))} medios={medios.map((m) => ({ id: m.id, nombre: m.nombre }))} hoy={hoyAR()} />
    </>
  );
}
