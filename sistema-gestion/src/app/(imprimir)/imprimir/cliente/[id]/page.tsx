import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { formatoARS } from "@/lib/dinero";
import { formatoFechaHora } from "@/lib/fecha";

export const metadata = { title: "Resumen de cuenta" };

export default async function ImprimirResumenCliente({ params }: { params: Promise<{ id: string }> }) {
  await requerirPermisoPagina("vender");
  const c = await db.cliente.findUnique({ where: { id: Number((await params).id) || -1 } });
  if (!c) notFound();
  const config = await db.configuracion.findUniqueOrThrow({ where: { id: 1 } });
  const movs = await db.cuentaCorrienteCliente.findMany({ where: { clienteId: c.id }, orderBy: { id: "asc" } });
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
          <p className="text-lg font-bold">RESUMEN DE CUENTA</p>
          <p>{formatoFechaHora(new Date())}</p>
        </div>
      </header>
      <p className="mt-3">Cliente: <b>{c.nombre}</b>{c.documento && <> · {c.tipoDocumento} {c.documento}</>}</p>
      <table className="mt-3 w-full">
        <thead><tr className="border-b border-black text-left"><th className="py-1">Fecha</th><th>Detalle</th><th className="text-right">Debe</th><th className="text-right">Haber</th><th className="text-right">Saldo</th></tr></thead>
        <tbody>
          {movs.map((m) => (
            <tr key={m.id} className="border-b border-slate-200">
              <td className="py-1 pr-2">{formatoFechaHora(m.creadoEn)}</td>
              <td className="pr-2">{m.descripcion}</td>
              <td className="text-right">{m.monto.gt(0) ? formatoARS(m.monto) : ""}</td>
              <td className="text-right">{m.monto.lt(0) ? formatoARS(m.monto.abs()) : ""}</td>
              <td className="text-right">{formatoARS(m.saldo)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-right text-lg font-bold">{c.saldo.gt(0) ? "Saldo adeudado" : c.saldo.isNegative() ? "Saldo a favor" : "Saldo"}: {formatoARS(c.saldo.abs())}</p>
      <p className="mt-6 text-center text-xs">Documento no válido como factura.</p>
    </div>
  );
}
