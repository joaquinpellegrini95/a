import { requerirPermisoPagina } from "@/lib/sesion";
import { EncabezadoPagina } from "@/components/ui";
import { Importador } from "./importador";

export const metadata = { title: "Importar productos" };
export const maxDuration = 60;

export default async function PaginaImportar() {
  await requerirPermisoPagina("editarProductos");
  return (
    <>
      <EncabezadoPagina titulo="Importar productos desde Excel o CSV" descripcion="Subí tu planilla, revisá la vista previa y confirmá. Si el código ya existe, el producto se actualiza; si no, se crea." />
      <Importador />
    </>
  );
}
