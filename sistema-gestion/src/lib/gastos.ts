import type { CategoriaGasto } from "@prisma/client";
import { db } from "@/lib/db";
import { redondear2, type Numerico } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/errores";
import { registrarAuditoria } from "@/lib/auditoria";
import { ETIQUETA_CATEGORIA_GASTO } from "@/lib/gastos-categorias";
import { bloquearCajaAbierta, cajaAbiertaDe, registrarMovimientoCaja } from "@/lib/caja";

/**
 * Registra un gasto. Si `sacarDeCaja` está marcado, el efectivo sale de la caja abierta de quien lo carga
 * (así la caja cierra bien); si no, se anota igual para los reportes (por ejemplo, pagado por transferencia).
 */
export async function registrarGasto(a: {
  usuarioId: number;
  fecha: string; // AAAA-MM-DD
  categoria: CategoriaGasto;
  monto: Numerico;
  descripcion: string;
  sacarDeCaja?: boolean;
}) {
  const monto = redondear2(a.monto);
  if (monto.lte(0)) throw new ErrorNegocio("El monto tiene que ser mayor a cero.", { monto: "Mayor a cero." });
  const descripcion = a.descripcion.trim();
  if (descripcion.length < 3) throw new ErrorNegocio("Contá en qué fue el gasto.", { descripcion: "Describí el gasto." });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.fecha) || Number.isNaN(Date.parse(a.fecha))) throw new ErrorNegocio("La fecha no es válida.", { fecha: "Fecha no válida." });

  return db.$transaction(async (tx) => {
    let cajaId: number | null = null;
    if (a.sacarDeCaja) {
      const caja = await cajaAbiertaDe(a.usuarioId, tx);
      if (!caja) throw new ErrorNegocio("Abrí tu caja para sacar el dinero de ahí, o desmarcá la opción.");
      await bloquearCajaAbierta(tx, caja.id);
      cajaId = caja.id;
    }
    const gasto = await tx.gasto.create({
      data: { fecha: new Date(`${a.fecha}T00:00:00.000Z`), categoria: a.categoria, monto, descripcion, usuarioId: a.usuarioId, cajaId },
    });
    if (cajaId) {
      const efectivo = await tx.medioPago.findFirstOrThrow({ where: { tipo: "EFECTIVO", activo: true } });
      await registrarMovimientoCaja(tx, { cajaId, tipo: "EGRESO", origen: "GASTO", medioPagoId: efectivo.id, monto, usuarioId: a.usuarioId, categoria: ETIQUETA_CATEGORIA_GASTO[a.categoria], descripcion });
    }
    await registrarAuditoria({ usuarioId: a.usuarioId, accion: "gasto_registrado", entidad: "gasto", entidadId: gasto.id, nuevo: { categoria: a.categoria, monto: monto.toFixed(2), descripcion } }, tx);
    return gasto;
  });
}

/** Los gastos no se borran: se anulan. Si habían salido de la caja, el efectivo vuelve a la caja abierta de quien anula. */
export async function anularGasto(a: { gastoId: number; usuarioId: number; motivo: string }) {
  const motivo = a.motivo.trim();
  if (motivo.length < 3) throw new ErrorNegocio("Indicá el motivo de la anulación.");
  return db.$transaction(async (tx) => {
    const previo = await tx.gasto.findUnique({ where: { id: a.gastoId } });
    if (!previo) throw new ErrorNegocio("El gasto no existe.");
    let cajaId: number | null = null;
    if (previo.cajaId) {
      const caja = await cajaAbiertaDe(a.usuarioId, tx);
      if (!caja) throw new ErrorNegocio("Abrí tu caja para anular: el efectivo vuelve a tu caja.");
      await bloquearCajaAbierta(tx, caja.id);
      cajaId = caja.id;
    }
    const marcado = await tx.gasto.updateMany({ where: { id: a.gastoId, anuladoEn: null }, data: { anuladoEn: new Date(), anuladoPorId: a.usuarioId, motivoAnulacion: motivo } });
    if (marcado.count !== 1) throw new ErrorNegocio("El gasto ya estaba anulado.");
    if (cajaId) {
      const efectivo = await tx.medioPago.findFirstOrThrow({ where: { tipo: "EFECTIVO", activo: true } });
      await registrarMovimientoCaja(tx, { cajaId, tipo: "INGRESO", origen: "ANULACION_GASTO", medioPagoId: efectivo.id, monto: previo.monto, usuarioId: a.usuarioId, categoria: ETIQUETA_CATEGORIA_GASTO[previo.categoria], descripcion: `Anulación de gasto: ${previo.descripcion}` });
    }
    await registrarAuditoria({ usuarioId: a.usuarioId, accion: "gasto_anulado", entidad: "gasto", entidadId: a.gastoId, anterior: { monto: previo.monto.toFixed(2) }, nuevo: { motivo } }, tx);
  });
}
