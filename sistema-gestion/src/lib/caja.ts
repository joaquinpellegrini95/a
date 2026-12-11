import { Prisma } from "@prisma/client";
import type { Caja, OrigenMovimientoCaja, TipoMovimientoCaja } from "@prisma/client";
import { db } from "@/lib/db";
import { D, redondear2, type Decimal, type Numerico } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/errores";
import { registrarAuditoria } from "@/lib/auditoria";

type Tx = Prisma.TransactionClient;

export async function cajaAbiertaDe(usuarioId: number, cliente: Tx | typeof db = db): Promise<Caja | null> {
  return cliente.caja.findFirst({ where: { usuarioId, cerradaEn: null } });
}

/** Regla 4: cada usuario tiene como máximo una caja abierta (lo garantiza también un índice único en la base). */
export async function abrirCaja(usuarioId: number, montoInicial: Numerico): Promise<Caja> {
  const monto = redondear2(montoInicial);
  if (monto.isNegative()) throw new ErrorNegocio("El monto inicial no puede ser negativo.");
  try {
    return await db.caja.create({ data: { usuarioId, montoInicial: monto } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new ErrorNegocio("Ya tenés una caja abierta. Cerrala antes de abrir otra.");
    }
    throw e;
  }
}

/** Bloquea la fila de la caja (FOR UPDATE) y verifica que siga abierta. Se usa dentro de transacciones. */
export async function bloquearCajaAbierta(tx: Tx, cajaId: number): Promise<void> {
  const filas = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM cajas WHERE id = ${cajaId} AND "cerradaEn" IS NULL FOR UPDATE`;
  if (filas.length === 0) throw new ErrorNegocio("La caja ya está cerrada.");
}

export async function registrarMovimientoCaja(
  tx: Tx,
  datos: {
    cajaId: number;
    tipo: TipoMovimientoCaja;
    origen: OrigenMovimientoCaja;
    medioPagoId: number;
    monto: Numerico;
    usuarioId: number;
    categoria?: string | null;
    descripcion?: string | null;
    ventaId?: number | null;
    devolucionId?: number | null;
  },
) {
  const monto = redondear2(datos.monto);
  if (monto.lte(0)) throw new ErrorNegocio("El monto del movimiento tiene que ser mayor a cero.");
  return tx.movimientoCaja.create({
    data: {
      cajaId: datos.cajaId,
      tipo: datos.tipo,
      origen: datos.origen,
      medioPagoId: datos.medioPagoId,
      monto,
      usuarioId: datos.usuarioId,
      categoria: datos.categoria ?? null,
      descripcion: datos.descripcion ?? null,
      ventaId: datos.ventaId ?? null,
      devolucionId: datos.devolucionId ?? null,
    },
  });
}

/** Ingreso o egreso manual (retiros, gastos, pago a proveedor...). Solo en la caja abierta del propio usuario. */
export async function movimientoManual(args: {
  usuarioId: number;
  tipo: TipoMovimientoCaja;
  medioPagoId: number;
  monto: Numerico;
  categoria: string;
  descripcion: string;
}) {
  return db.$transaction(async (tx) => {
    const caja = await cajaAbiertaDe(args.usuarioId, tx);
    if (!caja) throw new ErrorNegocio("Abrí tu caja para registrar movimientos.");
    await bloquearCajaAbierta(tx, caja.id);
    const medio = await tx.medioPago.findUnique({ where: { id: args.medioPagoId } });
    if (!medio || !medio.activo) throw new ErrorNegocio("Elegí un medio de pago válido.");
    if (medio.tipo === "CUENTA_CORRIENTE") throw new ErrorNegocio("La cuenta corriente no se usa en movimientos de caja.");
    return registrarMovimientoCaja(tx, { cajaId: caja.id, tipo: args.tipo, origen: "MANUAL", medioPagoId: args.medioPagoId, monto: args.monto, usuarioId: args.usuarioId, categoria: args.categoria, descripcion: args.descripcion });
  });
}

export interface ResumenMedio {
  medioPagoId: number;
  nombre: string;
  tipo: string;
  ingresos: Decimal;
  egresos: Decimal;
  inicial: Decimal; // solo el efectivo tiene monto inicial
  esperado: Decimal;
}

/** Lo que debería haber en la caja por medio de pago (el efectivo incluye el monto inicial). */
export async function resumenCaja(cajaId: number, cliente: Tx | typeof db = db): Promise<{ medios: ResumenMedio[]; esperadoEfectivo: Decimal }> {
  const caja = await cliente.caja.findUniqueOrThrow({ where: { id: cajaId } });
  const medios = await cliente.medioPago.findMany({ orderBy: [{ orden: "asc" }, { nombre: "asc" }] });
  const sumas = await cliente.movimientoCaja.groupBy({ by: ["medioPagoId", "tipo"], where: { cajaId }, _sum: { monto: true } });
  const resultado: ResumenMedio[] = [];
  for (const m of medios) {
    const ingresos = D(sumas.find((s) => s.medioPagoId === m.id && s.tipo === "INGRESO")?._sum.monto);
    const egresos = D(sumas.find((s) => s.medioPagoId === m.id && s.tipo === "EGRESO")?._sum.monto);
    const inicial = m.tipo === "EFECTIVO" ? caja.montoInicial : D(0);
    if (!m.activo && ingresos.isZero() && egresos.isZero()) continue;
    if (m.tipo === "CUENTA_CORRIENTE") continue;
    resultado.push({ medioPagoId: m.id, nombre: m.nombre, tipo: m.tipo, ingresos, egresos, inicial, esperado: inicial.plus(ingresos).minus(egresos) });
  }
  const esperadoEfectivo = resultado.filter((r) => r.tipo === "EFECTIVO").reduce((a, r) => a.plus(r.esperado), D(0));
  return { medios: resultado, esperadoEfectivo };
}

/**
 * Cierre con arqueo: el sistema calcula lo esperado por medio, la persona carga lo contado en efectivo
 * y queda registrada la diferencia (y auditada si no es cero).
 */
export async function cerrarCaja(args: { cajaId: number; usuarioId: number; contadoEfectivo: Numerico; observaciones?: string }) {
  return db.$transaction(async (tx) => {
    const caja = await tx.caja.findUnique({ where: { id: args.cajaId } });
    if (!caja || caja.usuarioId !== args.usuarioId) throw new ErrorNegocio("Solo podés cerrar tu propia caja.");
    await bloquearCajaAbierta(tx, caja.id); // impide que entre una venta mientras se cierra
    const contado = redondear2(args.contadoEfectivo);
    if (contado.isNegative()) throw new ErrorNegocio("El efectivo contado no puede ser negativo.");
    const { medios, esperadoEfectivo } = await resumenCaja(caja.id, tx);
    const diferencia = contado.minus(esperadoEfectivo);
    const cerrada = await tx.caja.update({
      where: { id: caja.id },
      data: {
        cerradaEn: new Date(),
        abiertaFlag: null,
        esperadoPorMedio: medios.map((m) => ({ medioPagoId: m.medioPagoId, nombre: m.nombre, tipo: m.tipo, esperado: m.esperado.toFixed(2) })),
        esperadoEfectivo,
        contadoEfectivo: contado,
        diferencia,
        observaciones: args.observaciones?.trim() || null,
      },
    });
    if (!diferencia.isZero()) {
      await registrarAuditoria(
        { usuarioId: args.usuarioId, accion: "diferencia_caja", entidad: "caja", entidadId: caja.id, anterior: { esperadoEfectivo: esperadoEfectivo.toFixed(2) }, nuevo: { contadoEfectivo: contado.toFixed(2), diferencia: diferencia.toFixed(2) } },
        tx,
      );
    }
    return cerrada;
  });
}
