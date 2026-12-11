import { requerirPermisoPagina } from "@/lib/sesion";
import { EncabezadoPagina } from "@/components/ui";
import { NuevaVenta } from "../../ventas/nueva/nueva-venta";
import { datosVenta } from "../../ventas/nueva/datos";

export const metadata = { title: "Nuevo presupuesto" };

export default async function PaginaNuevoPresupuesto() {
  const u = await requerirPermisoPagina("vender");
  const datos = await datosVenta();
  return (
    <>
      <EncabezadoPagina titulo="Nuevo presupuesto" descripcion="No descuenta stock ni mueve la caja. Si el cliente acepta, lo convertís en venta." />
      <NuevaVenta modo="presupuesto" rol={u.rol} {...datos} />
    </>
  );
}
