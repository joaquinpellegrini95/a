import { db } from "@/lib/db";
import { D, redondear2, type Numerico } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/errores";
import { registrarAuditoria } from "@/lib/auditoria";
import { moverStock } from "@/lib/stock";
import { siguienteNumero } from "@/lib/numeracion";
import { recalcularPreciosDeProducto } from "@/lib/precios";
import { movimientoCuentaProveedor } from "@/lib/cuenta-corriente";
import { pagarProveedorTx } from "@/lib/pagos-cuenta";

export interface CrearCompraEntrada {
  usuarioId: number;
  proveedorId: number;
  fecha: Date;
  tipoComprobante?: string | null;
  numeroComprobante?: string | null;
  items: { productoId: number; cantidad: Numerico; costoUnitario: Numerico }[];
  /** Si es true, el costo de cada producto pasa a ser el de esta compra (y se recalculan los precios automáticos). */
  actualizarCostos: boolean;
  observaciones?: string | null;
  /** Pago al momento de cargar la compra (opcional). */
  pago?: { medioPagoId: number; monto: Numerico } | null;
}

/**
 * Carga de compra: suma stock, genera la deuda con el proveedor y, si se pide, actualiza costos y paga.
 * Todo en una sola transacción (regla 2).
 */
export async function crearCompra(e: CrearCompraEntrada) {
  if (e.items.length === 0) throw new ErrorNegocio("Agregá al menos un producto.");
  return db.$transaction(
    async (tx) => {
      const proveedor = await tx.proveedor.findUnique({ where: { id: e.proveedorId } });
      if (!proveedor || !proveedor.activo) throw new ErrorNegocio("Elegí un proveedor válido.");
      const ids = [...new Set(e.items.map((i) => i.productoId))];
      const productos = await tx.producto.findMany({ where: { id: { in: ids } } });
      const porId = new Map(productos.map((p) => [p.id, p]));

      let total = D(0);
      const lineas = e.items.map((i) => {
        const p = porId.get(i.productoId);
        if (!p) throw new ErrorNegocio("Un producto de la compra no existe.");
        const cantidad = D(i.cantidad);
        const costo = redondear2(i.costoUnitario);
        if (cantidad.lte(0) || cantidad.decimalPlaces() > 3) throw new ErrorNegocio(`Cantidad inválida en "${p.nombre}".`);
        if (p.unidad === "UNIDAD" && !cantidad.isInteger()) throw new ErrorNegocio(`"${p.nombre}" se compra por unidad: la cantidad tiene que ser entera.`);
        if (costo.isNegative()) throw new ErrorNegocio(`Costo inválido en "${p.nombre}".`);
        const subtotal = redondear2(cantidad.mul(costo));
        total = total.plus(subtotal);
        return { p, cantidad, costo, subtotal };
      });
      if (total.lte(0)) throw new ErrorNegocio("El total de la compra tiene que ser mayor a cero.");

      const numero = await siguienteNumero(tx, "compra");
      const compra = await tx.compra.create({
        data: {
          numero,
          proveedorId: proveedor.id,
          fecha: e.fecha,
          tipoComprobante: e.tipoComprobante?.trim() || null,
          numeroComprobante: e.numeroComprobante?.trim() || null,
          total,
          actualizoCostos: e.actualizarCostos,
          observaciones: e.observaciones?.trim() || null,
          usuarioId: e.usuarioId,
          items: { create: lineas.map((l) => ({ productoId: l.p.id, codigo: l.p.codigo, descripcion: l.p.nombre, cantidad: l.cantidad, costoUnitario: l.costo, subtotal: l.subtotal })) },
        },
      });

      for (const l of lineas) {
        await moverStock(tx, { productoId: l.p.id, cantidad: l.cantidad, tipo: "COMPRA", usuarioId: e.usuarioId, referencia: `compra:${compra.id}` });
        if (e.actualizarCostos && !l.p.costo.equals(l.costo)) {
          await tx.producto.update({ where: { id: l.p.id }, data: { costo: l.costo } });
          await registrarAuditoria({ usuarioId: e.usuarioId, accion: "cambio_costo", entidad: "producto", entidadId: l.p.id, anterior: { costo: l.p.costo.toFixed(2) }, nuevo: { costo: l.costo.toFixed(2), compra: numero } }, tx);
          await recalcularPreciosDeProducto(tx, l.p.id, e.usuarioId);
        }
      }

      await movimientoCuentaProveedor(tx, { proveedorId: proveedor.id, tipo: "CARGO", monto: total, usuarioId: e.usuarioId, compraId: compra.id, descripcion: `Compra ${String(numero).padStart(8, "0")}${e.numeroComprobante ? ` · ${e.tipoComprobante ?? ""} ${e.numeroComprobante}` : ""}` });

      if (e.pago && D(e.pago.monto).gt(0)) {
        await pagarProveedorTx(tx, { proveedorId: proveedor.id, medioPagoId: e.pago.medioPagoId, monto: e.pago.monto, usuarioId: e.usuarioId, observaciones: `Pago de la compra ${String(numero).padStart(8, "0")}` });
      }
      return { compraId: compra.id, numero, total: total.toFixed(2) };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

/**
 * Anula una compra con los movimientos inversos: saca el stock y baja la deuda con el proveedor.
 * Si parte de la mercadería ya se vendió (el stock quedaría negativo), no se puede anular: hay que usar un ajuste.
 * El costo de los productos no se revierte (puede haber cambiado por otras compras).
 */
export async function anularCompra(a: { compraId: number; usuarioId: number; motivo: string }) {
  const motivo = a.motivo.trim();
  if (motivo.length < 3) throw new ErrorNegocio("Indicá el motivo de la anulación.", { motivo: "Obligatorio." });
  return db.$transaction(async (tx) => {
    const marcado = await tx.compra.updateMany({ where: { id: a.compraId, estado: "CONFIRMADA" }, data: { estado: "ANULADA", anuladaEn: new Date(), anuladaPorId: a.usuarioId, motivoAnulacion: motivo } });
    if (marcado.count !== 1) throw new ErrorNegocio("La compra no existe o ya está anulada.");
    const compra = await tx.compra.findUniqueOrThrow({ where: { id: a.compraId }, include: { items: true } });
    for (const it of compra.items) {
      const mov = await moverStock(tx, { productoId: it.productoId, cantidad: it.cantidad.neg(), tipo: "ANULACION", usuarioId: a.usuarioId, motivo: `Anulación de compra: ${motivo}`, referencia: `compra:${compra.id}` });
      if (mov.saldo.isNegative()) throw new ErrorNegocio(`No se puede anular: ya se vendió parte de "${it.descripcion}". Corregí el stock con un ajuste.`);
    }
    await movimientoCuentaProveedor(tx, { proveedorId: compra.proveedorId, tipo: "AJUSTE", monto: compra.total.neg(), usuarioId: a.usuarioId, compraId: compra.id, descripcion: `Anulación de compra ${String(compra.numero).padStart(8, "0")}: ${motivo}` });
    await registrarAuditoria({ usuarioId: a.usuarioId, accion: "anulacion_compra", entidad: "compra", entidadId: compra.id, anterior: { total: compra.total.toFixed(2) }, nuevo: { motivo } }, tx);
  });
}
