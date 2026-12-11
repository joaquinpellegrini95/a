import { requerirPermisoPagina } from "@/lib/sesion";
import { EncabezadoPagina, Tarjeta } from "@/components/ui";
import { FormularioProveedor } from "../formulario-proveedor";

export const metadata = { title: "Nuevo proveedor" };

export default async function NuevoProveedor() {
  await requerirPermisoPagina("editarProductos");
  return (
    <>
      <EncabezadoPagina titulo="Nuevo proveedor" />
      <Tarjeta><FormularioProveedor /></Tarjeta>
    </>
  );
}
