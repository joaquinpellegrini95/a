import { requerirPermisoPagina } from "@/lib/sesion";
import { EncabezadoPagina, Tarjeta } from "@/components/ui";
import { FormularioProducto } from "../formulario-producto";
import { opcionesFormulario } from "../datos";

export const metadata = { title: "Nuevo producto" };

export default async function NuevoProducto() {
  await requerirPermisoPagina("editarProductos");
  const op = await opcionesFormulario();
  return (
    <>
      <EncabezadoPagina titulo="Nuevo producto" />
      <Tarjeta><FormularioProducto {...op} /></Tarjeta>
    </>
  );
}
