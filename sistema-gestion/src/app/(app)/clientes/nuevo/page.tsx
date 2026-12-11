import { requerirPermisoPagina, requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { EncabezadoPagina, Tarjeta } from "@/components/ui";
import { FormularioCliente } from "../formulario-cliente";

export const metadata = { title: "Nuevo cliente" };

export default async function NuevoCliente() {
  const u = await requerirPermisoPagina("vender");
  return (
    <>
      <EncabezadoPagina titulo="Nuevo cliente" />
      <Tarjeta><FormularioCliente puedeLimite={puede(u.rol, "editarProductos")} /></Tarjeta>
    </>
  );
}
