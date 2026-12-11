import type { Prisma, TipoMovimientoCuenta } from "@prisma/client";
import { D, redondear2, type Decimal, type Numerico } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/errores";

type Tx = Prisma.TransactionClient;

/** Bloquea la fila del cliente hasta el fin de la transacción (para controlar el límite de crédito sin carreras). */
export async function bloquearCliente(tx: Tx, clienteId: number) {
  const f = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM clientes WHERE id = ${clienteId} FOR UPDATE`;
  if (f.length === 0) throw new ErrorNegocio("El cliente no existe.");
}

/**
 * Único punto de entrada para mover la cuenta corriente de un cliente (dentro de una transacción).
 * `monto` va con signo: positivo aumenta la deuda (cargo), negativo la reduce (pago / ajuste).
 * El saldo del cliente se actualiza de forma atómica y queda guardado en el movimiento.
 */
export async function movimientoCuentaCliente(
  tx: Tx,
  a: { clienteId: number; tipo: TipoMovimientoCuenta; monto: Numerico; usuarioId: number; ventaId?: number | null; pagoClienteId?: number | null; descripcion?: string | null },
) {
  const monto = redondear2(a.monto);
  const c = await tx.cliente.update({ where: { id: a.clienteId }, data: { saldo: { increment: monto } }, select: { saldo: true } });
  return tx.cuentaCorrienteCliente.create({
    data: { clienteId: a.clienteId, tipo: a.tipo, monto, saldo: c.saldo, ventaId: a.ventaId ?? null, pagoClienteId: a.pagoClienteId ?? null, descripcion: a.descripcion ?? null, usuarioId: a.usuarioId },
  });
}

/** Igual que la de clientes, para proveedores: positivo = compra a pagar (cargo), negativo = pago. */
export async function movimientoCuentaProveedor(
  tx: Tx,
  a: { proveedorId: number; tipo: TipoMovimientoCuenta; monto: Numerico; usuarioId: number; compraId?: number | null; pagoProveedorId?: number | null; descripcion?: string | null },
) {
  const monto = redondear2(a.monto);
  const p = await tx.proveedor.update({ where: { id: a.proveedorId }, data: { saldo: { increment: monto } }, select: { saldo: true } });
  return tx.cuentaCorrienteProveedor.create({
    data: { proveedorId: a.proveedorId, tipo: a.tipo, monto, saldo: p.saldo, compraId: a.compraId ?? null, pagoProveedorId: a.pagoProveedorId ?? null, descripcion: a.descripcion ?? null, usuarioId: a.usuarioId },
  });
}

/**
 * Antigüedad de la deuda: fecha del cargo más viejo que todavía no está cubierto.
 * Los pagos se imputan a los cargos más antiguos primero, así que la deuda actual corresponde a los cargos más recientes.
 */
export function fechaDeudaMasAntigua(saldo: Numerico, cargos: { monto: Decimal; creadoEn: Date }[]): Date | null {
  let pendiente = D(saldo);
  if (pendiente.lte(0)) return null;
  const masNuevosPrimero = [...cargos].filter((c) => c.monto.gt(0)).sort((a, b) => b.creadoEn.getTime() - a.creadoEn.getTime());
  let fecha: Date | null = null;
  for (const c of masNuevosPrimero) {
    if (pendiente.lte(0)) break;
    fecha = c.creadoEn;
    pendiente = pendiente.minus(c.monto);
  }
  return fecha;
}
