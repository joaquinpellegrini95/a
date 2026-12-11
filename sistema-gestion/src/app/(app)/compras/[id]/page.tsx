import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { formatoARS, formatoCantidad } from "@/lib/dinero";
import { formatoFecha, formatoFechaHora } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";
import { EncabezadoPagina, EnlaceBoton, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { AnularConMotivo } from "@/components/anular-con-motivo";
import { anularCompraAccion } from "../actions";

export const metadata = { title: "Compra" };

export default async function PaginaCompra({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nueva?: string }> }) {
  await requerirPermisoPagina("cargarComprasAjustarStock");
  const c = await db.compra.findUnique({ where: { id: Number((await params).id) || -1 }, include: { items: { orderBy: { id: "asc" } }, proveedor: true, usuario: true } });
  if (!c) notFound();
  const nueva = (await searchParams).nueva;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <EncabezadoPagina titulo={`Compra N° ${formatoNumeroInterno(c.numero)}`} descripcion={`${formatoFecha(c.fecha)} · cargada por ${c.usuario.nombre} el ${formatoFechaHora(c.creadoEn)}`} acciones={<EnlaceBoton href="/compras">← Compras</EnlaceBoton>} />
      {nueva && <p role="status" className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-900">Compra registrada. El stock ya está actualizado.</p>}
      {c.estado === "ANULADA" && <div className="rounded-xl bg-red-50 p-4 text-sm text-red-900"><p className="font-semibold">Compra anulada el {formatoFechaHora(c.anuladaEn)}.</p><p>Motivo: {c.motivoAnulacion}</p></div>}
      <Tarjeta>
        <p className="mb-3 text-sm">Proveedor: <Link className="font-medium text-marca-700 hover:underline" href={`/proveedores/${c.proveedorId}`}>{c.proveedor.razonSocial}</Link>{(c.tipoComprobante || c.numeroComprobante) && <> · {c.tipoComprobante} {c.numeroComprobante}</>}</p>
        <Tabla>
          <thead><tr><Th>Producto</Th><Th className="text-right">Cant.</Th><Th className="text-right">Costo</Th><Th className="text-right">Importe</Th></tr></thead>
          <tbody>
            {c.items.map((i) => (
              <tr key={i.id}><Td>{i.descripcion}<span className="block text-xs text-slate-500">{i.codigo}</span></Td><Td className="text-right">{formatoCantidad(i.cantidad)}</Td><Td className="text-right">{formatoARS(i.costoUnitario)}</Td><Td className="text-right">{formatoARS(i.subtotal)}</Td></tr>
            ))}
          </tbody>
        </Tabla>
        <p className="mt-3 text-right text-lg font-bold">Total {formatoARS(c.total)}</p>
        <p className="text-right text-xs text-slate-500">{c.actualizoCostos ? "Actualizó el costo de los productos." : "No actualizó los costos."}</p>
        {c.observaciones && <p className="mt-2 text-sm text-slate-600">{c.observaciones}</p>}
      </Tarjeta>
      {c.estado === "CONFIRMADA" && (
        <Tarjeta titulo="Corrección">
          <AnularConMotivo accion={anularCompraAccion.bind(null, c.id)} etiqueta="Anular compra" aviso="Saca el stock y baja la deuda con el proveedor. No se puede si ya se vendió parte de la mercadería." />
        </Tarjeta>
      )}
    </div>
  );
}
