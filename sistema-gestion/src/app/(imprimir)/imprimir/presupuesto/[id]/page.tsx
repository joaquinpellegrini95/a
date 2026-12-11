import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { formatoARS, formatoCantidad } from "@/lib/dinero";
import { formatoFecha, formatoFechaHora } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";

export const metadata = { title: "Presupuesto" };

export default async function ImprimirPresupuesto({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  const p = await db.presupuesto.findUnique({ where: { id: Number((await params).id) || -1 }, include: { items: { orderBy: { id: "asc" } }, usuario: true } });
  if (!p || (u.rol === "VENDEDOR" && p.usuarioId !== u.id)) notFound();
  const config = await db.configuracion.findUniqueOrThrow({ where: { id: 1 } });
  return (
    <div className="mx-auto max-w-3xl text-sm">
      <style>{"@page { size: A4; margin: 15mm; }"}</style>
      <header className="flex justify-between border-b border-black pb-2">
        <div>
          <p className="text-xl font-bold">{config.nombreNegocio}</p>
          {config.cuit && <p>CUIT {config.cuit}</p>}
          {config.direccion && <p>{config.direccion}</p>}
          {config.telefono && <p>Tel. {config.telefono}</p>}
        </div>
        <div className="text-right">
          <p className="text-lg font-bold">PRESUPUESTO</p>
          <p>N° {formatoNumeroInterno(p.numero)}</p>
          <p>{formatoFechaHora(p.creadoEn)}</p>
          <p>Válido hasta el {formatoFecha(p.vencimiento)}</p>
        </div>
      </header>
      {p.clienteNombre && <p className="mt-3">Cliente: <b>{p.clienteNombre}</b></p>}
      <table className="mt-3 w-full">
        <thead><tr className="border-b border-black text-left"><th className="py-1">Código</th><th>Descripción</th><th className="text-right">Cant.</th><th className="text-right">Precio</th><th className="text-right">Importe</th></tr></thead>
        <tbody>
          {p.items.map((i) => (
            <tr key={i.id} className="border-b border-slate-200">
              <td className="py-1">{i.codigo}</td><td>{i.descripcion}</td>
              <td className="text-right">{formatoCantidad(i.cantidad)}</td>
              <td className="text-right">{formatoARS(i.precioUnitario)}</td>
              <td className="text-right">{formatoARS(i.neto)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 ml-auto max-w-xs space-y-1">
        {p.descuento.gt(0) && <p className="flex justify-between"><span>Descuento</span><span>−{formatoARS(p.descuento)}</span></p>}
        <p className="flex justify-between border-t border-black pt-1 text-lg font-bold"><span>TOTAL</span><span>{formatoARS(p.total)}</span></p>
      </div>
      {p.observaciones && <p className="mt-3">{p.observaciones}</p>}
      <p className="mt-6 text-center text-xs">Documento no válido como factura. Precios con IVA incluido, sujetos a modificación luego del vencimiento.</p>
    </div>
  );
}
