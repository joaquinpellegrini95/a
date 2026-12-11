import { Prisma } from "@prisma/client";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { formatoARS, formatoCantidad } from "@/lib/dinero";
import { formatoFechaHora } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";

export const metadata = { title: "Comprobante de venta" };

export default async function ImprimirVenta({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string }> }) {
  const u = await requerirUsuario();
  const venta = await db.venta.findUnique({ where: { id: Number((await params).id) || -1 }, include: { items: { orderBy: { id: "asc" } }, pagos: { include: { medioPago: true } }, usuario: true, cliente: true } });
  if (!venta || (u.rol === "VENDEDOR" && venta.usuarioId !== u.id)) notFound();
  const config = await db.configuracion.findUniqueOrThrow({ where: { id: 1 } });
  const ticket = (await searchParams).formato !== "a4";
  const descuentos = venta.items.reduce((a, i) => a.plus(i.descuentoLinea), venta.descuento);

  return (
    <div className={ticket ? "mx-auto w-[80mm] max-w-full font-mono text-[12px] leading-snug" : "mx-auto max-w-3xl text-sm"}>
      <style>{ticket ? "@page { size: 80mm auto; margin: 3mm; }" : "@page { size: A4; margin: 15mm; }"}</style>
      <header className="text-center">
        <p className={ticket ? "text-sm font-bold" : "text-xl font-bold"}>{config.nombreNegocio}</p>
        {config.cuit && <p>CUIT {config.cuit}</p>}
        {config.direccion && <p>{config.direccion}</p>}
        {config.telefono && <p>Tel. {config.telefono}</p>}
      </header>
      <hr className="my-2 border-dashed border-black" />
      <p className="font-bold">{venta.estado === "ANULADA" ? "VENTA ANULADA" : "Comprobante de venta"} N° {formatoNumeroInterno(venta.numero)}</p>
      <p>{formatoFechaHora(venta.creadoEn)}</p>
      <p>Atendió: {venta.usuario.nombre}</p>
      {venta.cliente && <p>Cliente: {venta.cliente.nombre}</p>}
      <hr className="my-2 border-dashed border-black" />
      <table className="w-full">
        <thead>
          <tr className="text-left"><th>Descripción</th><th className="text-right">Cant.</th><th className="text-right">Importe</th></tr>
        </thead>
        <tbody>
          {venta.items.map((i) => (
            <tr key={i.id} className="align-top">
              <td className="pr-1">{i.descripcion}<br /><span className="text-[10px]">{formatoARS(i.precioUnitario)} c/u</span></td>
              <td className="text-right">{formatoCantidad(i.cantidad)}</td>
              <td className="text-right">{formatoARS(i.neto)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr className="my-2 border-dashed border-black" />
      {descuentos.gt(0) && <p className="flex justify-between"><span>Descuentos</span><span>−{formatoARS(descuentos)}</span></p>}
      {venta.recargo.gt(0) && <p className="flex justify-between"><span>Recargos</span><span>{formatoARS(venta.recargo)}</span></p>}
      {!venta.redondeo.isZero() && <p className="flex justify-between"><span>Redondeo</span><span>{formatoARS(venta.redondeo)}</span></p>}
      <p className="flex justify-between text-base font-bold"><span>TOTAL</span><span>{formatoARS(venta.total)}</span></p>
      <hr className="my-2 border-dashed border-black" />
      {venta.pagos.map((p) => (
        <p key={p.id} className="flex justify-between"><span>{p.medioPago.nombre}</span><span>{formatoARS(p.monto)}</span></p>
      ))}
      {venta.pagos.some((p) => p.vuelto.gt(0)) && <p className="flex justify-between"><span>Vuelto</span><span>{formatoARS(venta.pagos.reduce((a, p) => a.plus(p.vuelto), new Prisma.Decimal(0)))}</span></p>}
      <hr className="my-2 border-dashed border-black" />
      <p className="text-center font-bold">Documento no válido como factura</p>
      <p className="text-center">¡Gracias por su compra!</p>
    </div>
  );
}
