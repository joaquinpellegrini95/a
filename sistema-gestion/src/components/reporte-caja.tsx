import { db } from "@/lib/db";
import { D, formatoARS } from "@/lib/dinero";
import { formatoFechaHora } from "@/lib/fecha";
import { resumenCaja } from "@/lib/caja";
import { formatoNumeroInterno } from "@/lib/numeracion";

const ORIGEN: Record<string, string> = { VENTA: "Venta", ANULACION_VENTA: "Anulación", DEVOLUCION: "Devolución", MANUAL: "Manual" };

/** Reporte de una caja (abierta o cerrada): esperado por medio, arqueo y movimientos. Lo usan la pantalla y la impresión. */
export async function ReporteCaja({ cajaId }: { cajaId: number }) {
  const caja = await db.caja.findUniqueOrThrow({ where: { id: cajaId }, include: { usuario: true } });
  const [resumen, movimientos] = await Promise.all([
    resumenCaja(cajaId),
    db.movimientoCaja.findMany({ where: { cajaId }, orderBy: { creadoEn: "asc" }, include: { medioPago: true, venta: true } }),
  ]);
  // Si está cerrada se muestran los valores que quedaron guardados al cerrar.
  const esperadoEfectivo = caja.esperadoEfectivo ?? resumen.esperadoEfectivo;
  const ventas = await db.venta.aggregate({ where: { cajaId, estado: "CONFIRMADA" }, _sum: { total: true }, _count: true });

  return (
    <div className="text-sm">
      <h1 className="text-xl font-bold">Caja de {caja.usuario.nombre}</h1>
      <p className="text-slate-600">
        Apertura: {formatoFechaHora(caja.abiertaEn)} · {caja.cerradaEn ? `Cierre: ${formatoFechaHora(caja.cerradaEn)}` : "Abierta"}
      </p>
      <p className="mt-1">Ventas confirmadas: <b>{ventas._count}</b> por <b>{formatoARS(ventas._sum.total ?? 0)}</b></p>

      <h2 className="mt-4 font-semibold">Por medio de pago</h2>
      <table className="mt-1 w-full">
        <thead><tr className="border-b border-slate-300 text-left"><th className="py-1">Medio</th><th className="text-right">Inicial</th><th className="text-right">Ingresos</th><th className="text-right">Egresos</th><th className="text-right">Esperado</th></tr></thead>
        <tbody>
          {resumen.medios.map((m) => (
            <tr key={m.medioPagoId} className="border-b border-slate-100">
              <td className="py-1">{m.nombre}</td>
              <td className="text-right">{m.inicial.gt(0) ? formatoARS(m.inicial) : "—"}</td>
              <td className="text-right">{formatoARS(m.ingresos)}</td>
              <td className="text-right">{formatoARS(m.egresos)}</td>
              <td className="text-right font-medium">{formatoARS(m.esperado)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {caja.cerradaEn && (
        <div className="mt-4 rounded-lg border border-slate-300 p-3">
          <h2 className="font-semibold">Arqueo de efectivo</h2>
          <p className="flex justify-between"><span>Esperado</span><span>{formatoARS(esperadoEfectivo)}</span></p>
          <p className="flex justify-between"><span>Contado</span><span>{formatoARS(caja.contadoEfectivo)}</span></p>
          <p className={`flex justify-between font-bold ${D(caja.diferencia).isZero() ? "" : "text-red-700"}`}>
            <span>Diferencia</span>
            <span>{formatoARS(caja.diferencia)}{D(caja.diferencia).gt(0) ? " (sobra)" : D(caja.diferencia).lt(0) ? " (falta)" : ""}</span>
          </p>
          {caja.observaciones && <p className="mt-1 text-slate-600">Observaciones: {caja.observaciones}</p>}
        </div>
      )}

      <h2 className="mt-4 font-semibold">Movimientos ({movimientos.length})</h2>
      <table className="mt-1 w-full">
        <thead><tr className="border-b border-slate-300 text-left"><th className="py-1">Hora</th><th>Origen</th><th>Medio</th><th>Detalle</th><th className="text-right">Monto</th></tr></thead>
        <tbody>
          {movimientos.map((m) => (
            <tr key={m.id} className="border-b border-slate-100 align-top">
              <td className="py-1 pr-2">{formatoFechaHora(m.creadoEn)}</td>
              <td className="pr-2">{ORIGEN[m.origen]}</td>
              <td className="pr-2">{m.medioPago.nombre}</td>
              <td className="pr-2">{m.venta ? `Venta ${formatoNumeroInterno(m.venta.numero)}` : [m.categoria, m.descripcion].filter(Boolean).join(" · ")}</td>
              <td className="text-right">{m.tipo === "INGRESO" ? "+" : "−"}{formatoARS(m.monto)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
