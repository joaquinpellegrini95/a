import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { EncabezadoPagina, EnlaceBoton, Tarjeta } from "@/components/ui";
import { FormularioProveedor } from "../formulario-proveedor";

export const metadata = { title: "Proveedor" };

export default async function FichaProveedor({ params }: { params: Promise<{ id: string }> }) {
  await requerirPermisoPagina("editarProductos");
  const p = await db.proveedor.findUnique({ where: { id: Number((await params).id) || -1 } });
  if (!p) notFound();
  return (
    <>
      <EncabezadoPagina titulo={p.razonSocial} acciones={<EnlaceBoton href="/proveedores">← Volver</EnlaceBoton>} />
      <Tarjeta>
        <FormularioProveedor
          proveedor={{ id: p.id, razonSocial: p.razonSocial, cuit: p.cuit ?? "", condicionIva: p.condicionIva, telefono: p.telefono ?? "", email: p.email ?? "", direccion: p.direccion ?? "", notas: p.notas ?? "", activo: p.activo }}
        />
      </Tarjeta>
    </>
  );
}
