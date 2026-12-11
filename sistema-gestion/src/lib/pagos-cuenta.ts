import { db } from "@/lib/db";
import { redondear2, type Numerico } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/errores";
import { registrarAuditoria } from "@/lib/auditoria";
import { bloquearCajaAbierta, cajaAbiertaDe, registrarMovimientoCaja } from "@/lib/caja";
import { movimientoCuentaCliente, movimientoCuentaProveedor } from "@/lib/cuenta-corriente";
import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

async function medioDePago(tx: Tx, id: number) {
  const m = await tx.medioPago.findUnique({ where: { id } });
  if (!m || !m.activo) throw new ErrorNegocio("Elegí un medio de pago válido.");
  if (m.tipo === "CUENTA_CORRIENTE") throw new ErrorNegocio("La cuenta corriente no es un medio de cobro ni de pago.");
  return m;
}

/* ------------------------------------ Clientes ------------------------------------ */

/** Cobro de un cliente: baja su deuda y entra a la caja abierta de quien cobra (en el medio con que pagó). */
export async function registrarPagoCliente(a: { clienteId: number; medioPagoId: number; monto: Numerico; usuarioId: number; observaciones?: string | null }) {
  const monto = redondear2(a.monto);
  if (monto.lte(0)) throw new ErrorNegocio("El monto tiene que ser mayor a cero.", { monto: "Mayor a cero." });
  return db.$transaction(async (tx) => {
    const caja = await cajaAbiertaDe(a.usuarioId, tx);
    if (!caja) throw new ErrorNegocio("Abrí tu caja para registrar el cobro.");
    await bloquearCajaAbierta(tx, caja.id);
    const cliente = await tx.cliente.findUnique({ where: { id: a.clienteId } });
    if (!cliente) throw new ErrorNegocio("El cliente no existe.");
    const medio = await medioDePago(tx, a.medioPagoId);
    const pago = await tx.pagoCliente.create({ data: { clienteId: a.clienteId, medioPagoId: medio.id, monto, cajaId: caja.id, usuarioId: a.usuarioId, observaciones: a.observaciones?.trim() || null } });
    await movimientoCuentaCliente(tx, { clienteId: a.clienteId, tipo: "PAGO", monto: monto.neg(), usuarioId: a.usuarioId, pagoClienteId: pago.id, descripcion: `Pago (${medio.nombre})` });
    await registrarMovimientoCaja(tx, { cajaId: caja.id, tipo: "INGRESO", origen: "COBRO_CLIENTE", medioPagoId: medio.id, monto, usuarioId: a.usuarioId, descripcion: `Cobro a ${cliente.nombre}` });
    return pago;
  });
}

/** Anula un cobro con el movimiento inverso: vuelve la deuda y el dinero sale de la caja abierta de quien anula. */
export async function anularPagoCliente(a: { pagoId: number; usuarioId: number; motivo: string }) {
  const motivo = a.motivo.trim();
  if (motivo.length < 3) throw new ErrorNegocio("Indicá el motivo de la anulación.");
  return db.$transaction(async (tx) => {
    const caja = await cajaAbiertaDe(a.usuarioId, tx);
    if (!caja) throw new ErrorNegocio("Abrí tu caja para anular: el reintegro sale de tu caja.");
    await bloquearCajaAbierta(tx, caja.id);
    const marcado = await tx.pagoCliente.updateMany({ where: { id: a.pagoId, anuladoEn: null }, data: { anuladoEn: new Date(), anuladoPorId: a.usuarioId, motivoAnulacion: motivo } });
    if (marcado.count !== 1) throw new ErrorNegocio("El pago no existe o ya está anulado.");
    const pago = await tx.pagoCliente.findUniqueOrThrow({ where: { id: a.pagoId }, include: { cliente: true } });
    await movimientoCuentaCliente(tx, { clienteId: pago.clienteId, tipo: "AJUSTE", monto: pago.monto, usuarioId: a.usuarioId, pagoClienteId: pago.id, descripcion: `Anulación de pago: ${motivo}` });
    await registrarMovimientoCaja(tx, { cajaId: caja.id, tipo: "EGRESO", origen: "ANULACION_COBRO", medioPagoId: pago.medioPagoId, monto: pago.monto, usuarioId: a.usuarioId, descripcion: `Anulación de cobro a ${pago.cliente.nombre}` });
    await registrarAuditoria({ usuarioId: a.usuarioId, accion: "anulacion_pago_cliente", entidad: "pago_cliente", entidadId: pago.id, anterior: { monto: pago.monto.toFixed(2) }, nuevo: { motivo } }, tx);
  });
}

/* ----------------------------------- Proveedores ----------------------------------- */

/** Pago a un proveedor. Si sale en efectivo, es un egreso de la caja abierta de quien paga. */
export async function pagarProveedorTx(tx: Tx, a: { proveedorId: number; medioPagoId: number; monto: Numerico; usuarioId: number; observaciones?: string | null }) {
  const monto = redondear2(a.monto);
  if (monto.lte(0)) throw new ErrorNegocio("El monto tiene que ser mayor a cero.", { monto: "Mayor a cero." });
  const proveedor = await tx.proveedor.findUnique({ where: { id: a.proveedorId } });
  if (!proveedor) throw new ErrorNegocio("El proveedor no existe.");
  const medio = await medioDePago(tx, a.medioPagoId);
  let cajaId: number | null = null;
  if (medio.tipo === "EFECTIVO") {
    const caja = await cajaAbiertaDe(a.usuarioId, tx);
    if (!caja) throw new ErrorNegocio("Abrí tu caja para pagar en efectivo: el pago sale de tu caja.");
    await bloquearCajaAbierta(tx, caja.id);
    cajaId = caja.id;
  }
  const pago = await tx.pagoProveedor.create({ data: { proveedorId: a.proveedorId, medioPagoId: medio.id, monto, cajaId, usuarioId: a.usuarioId, observaciones: a.observaciones?.trim() || null } });
  await movimientoCuentaProveedor(tx, { proveedorId: a.proveedorId, tipo: "PAGO", monto: monto.neg(), usuarioId: a.usuarioId, pagoProveedorId: pago.id, descripcion: `Pago (${medio.nombre})` });
  if (cajaId) {
    await registrarMovimientoCaja(tx, { cajaId, tipo: "EGRESO", origen: "PAGO_PROVEEDOR", medioPagoId: medio.id, monto, usuarioId: a.usuarioId, categoria: "Pago a proveedor", descripcion: `Pago a ${proveedor.razonSocial}` });
  }
  return pago;
}

export async function pagarProveedor(a: Parameters<typeof pagarProveedorTx>[1]) {
  return db.$transaction((tx) => pagarProveedorTx(tx, a));
}

export async function anularPagoProveedor(a: { pagoId: number; usuarioId: number; motivo: string }) {
  const motivo = a.motivo.trim();
  if (motivo.length < 3) throw new ErrorNegocio("Indicá el motivo de la anulación.");
  return db.$transaction(async (tx) => {
    const previo = await tx.pagoProveedor.findUnique({ where: { id: a.pagoId } });
    if (!previo) throw new ErrorNegocio("El pago no existe.");
    let cajaId: number | null = null;
    if (previo.cajaId) {
      const caja = await cajaAbiertaDe(a.usuarioId, tx);
      if (!caja) throw new ErrorNegocio("Abrí tu caja para anular un pago en efectivo: el dinero vuelve a tu caja.");
      await bloquearCajaAbierta(tx, caja.id);
      cajaId = caja.id;
    }
    const marcado = await tx.pagoProveedor.updateMany({ where: { id: a.pagoId, anuladoEn: null }, data: { anuladoEn: new Date(), anuladoPorId: a.usuarioId, motivoAnulacion: motivo } });
    if (marcado.count !== 1) throw new ErrorNegocio("El pago ya está anulado.");
    const pago = await tx.pagoProveedor.findUniqueOrThrow({ where: { id: a.pagoId }, include: { proveedor: true } });
    await movimientoCuentaProveedor(tx, { proveedorId: pago.proveedorId, tipo: "AJUSTE", monto: pago.monto, usuarioId: a.usuarioId, pagoProveedorId: pago.id, descripcion: `Anulación de pago: ${motivo}` });
    if (cajaId) {
      await registrarMovimientoCaja(tx, { cajaId, tipo: "INGRESO", origen: "ANULACION_PAGO_PROVEEDOR", medioPagoId: pago.medioPagoId, monto: pago.monto, usuarioId: a.usuarioId, descripcion: `Anulación de pago a ${pago.proveedor.razonSocial}` });
    }
    await registrarAuditoria({ usuarioId: a.usuarioId, accion: "anulacion_pago_proveedor", entidad: "pago_proveedor", entidadId: pago.id, anterior: { monto: pago.monto.toFixed(2) }, nuevo: { motivo } }, tx);
  });
}
