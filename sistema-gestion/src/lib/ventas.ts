import { normalizarComprobanteManual } from "@/lib/comprobantes";
import { Prisma } from "@prisma/client";
import type { Rol, TipoComprobante, UnidadMedida } from "@prisma/client";
import { db } from "@/lib/db";
import { D, redondear2, type Decimal, type Numerico } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/errores";
import { registrarAuditoria } from "@/lib/auditoria";
import { moverStock } from "@/lib/stock";
import { siguienteNumero } from "@/lib/numeracion";
import { bloquearCajaAbierta, cajaAbiertaDe, registrarMovimientoCaja } from "@/lib/caja";
import { calcularBase, calcularCobro, montoDescuento, porcentajeDescuento, type Descuento, type TipoMedio } from "@/lib/venta-calculo";
import { hoyAR, rangoDiaAR, sumarDias } from "@/lib/fecha";
import { bloquearCliente, movimientoCuentaCliente } from "@/lib/cuenta-corriente";

type Tx = Prisma.TransactionClient;

export interface ItemEntrada {
  productoId: number;
  cantidad: Numerico;
  descuentoLinea?: Descuento | null;
}

export interface PagoEntradaVenta {
  medioPagoId: number;
  monto: Numerico;
  entregado?: Numerico | null;
}

export interface CrearVentaEntrada {
  usuarioId: number;
  rol: Rol;
  items: ItemEntrada[];
  descuentoGeneral?: Descuento | null;
  pagos: PagoEntradaVenta[];
  comprobante?: { tipo?: TipoComprobante | null; numero?: string | null; puntoVenta?: string | null };
  observaciones?: string | null;
  /** Si se convierte un presupuesto, los ítems y precios salen del presupuesto guardado (se ignora `items`). */
  presupuestoId?: number | null;
  /** Cliente registrado (obligatorio si algún pago es a cuenta corriente). */
  clienteId?: number | null;
  /** Encargado o administrador que autorizó un descuento mayor al límite o superar el crédito (ya verificado). */
  autorizadoPorId?: number | null;
}

export interface ResultadoVenta {
  ventaId: number;
  numero: number;
  total: string;
  vuelto: string;
  advertenciasStock: { producto: string; stock: string }[];
}

interface LineaResuelta {
  productoId: number;
  codigo: string;
  descripcion: string;
  unidad: UnidadMedida;
  cantidad: Decimal;
  precioUnitario: Decimal;
  costoUnitario: Decimal;
  alicuotaIva: Decimal;
  descuentoLinea?: Descuento | null;
}

function validarCantidad(cantidad: Decimal, unidad: UnidadMedida, nombre: string) {
  if (cantidad.lte(0)) throw new ErrorNegocio(`La cantidad de "${nombre}" tiene que ser mayor a cero.`);
  if (unidad === "UNIDAD" && !cantidad.isInteger()) throw new ErrorNegocio(`"${nombre}" se vende por unidad: la cantidad tiene que ser un número entero.`);
  if (cantidad.decimalPlaces() > 3) throw new ErrorNegocio(`La cantidad de "${nombre}" admite hasta 3 decimales.`);
}

/** Precios actuales de la lista general: la venta SIEMPRE usa el precio de la base, nunca el que mande la pantalla. */
async function resolverLineas(tx: Tx, items: ItemEntrada[]): Promise<LineaResuelta[]> {
  if (items.length === 0) throw new ErrorNegocio("Agregá al menos un producto.");
  const general = await tx.listaPrecio.findFirst({ where: { esGeneral: true } });
  if (!general) throw new ErrorNegocio("Falta configurar la lista de precios general.");
  const ids = [...new Set(items.map((i) => i.productoId))];
  const productos = await tx.producto.findMany({ where: { id: { in: ids } }, include: { precios: { where: { listaId: general.id } } } });
  const porId = new Map(productos.map((p) => [p.id, p]));
  return items.map((it) => {
    const p = porId.get(it.productoId);
    if (!p) throw new ErrorNegocio("Un producto del carrito ya no existe.");
    if (!p.activo) throw new ErrorNegocio(`"${p.nombre}" está dado de baja.`);
    const precio = p.precios[0]?.precio;
    if (!precio || precio.lte(0)) throw new ErrorNegocio(`"${p.nombre}" no tiene precio de venta cargado.`);
    const cantidad = D(it.cantidad);
    validarCantidad(cantidad, p.unidad, p.nombre);
    return {
      productoId: p.id,
      codigo: p.codigo,
      descripcion: p.nombre,
      unidad: p.unidad,
      cantidad,
      precioUnitario: precio,
      costoUnitario: p.costo,
      alicuotaIva: p.alicuotaIva,
      descuentoLinea: it.descuentoLinea ?? null,
    };
  });
}

/** Regla 9: un vendedor no puede dar un descuento mayor al límite sin la autorización de un encargado o administrador. */
function controlarDescuentos(
  config: { permitirDescuentos: boolean; limiteDescuentoVendedor: Decimal },
  rol: Rol,
  autorizadoPorId: number | null | undefined,
  totales: ReturnType<typeof calcularBase>,
) {
  const descLineas = totales.lineas.reduce((a, l) => a.plus(l.descuentoLinea), D(0));
  const descTotal = descLineas.plus(totales.descuentoGeneral);
  if (descTotal.isZero()) return;
  if (!config.permitirDescuentos) throw new ErrorNegocio("Los descuentos están desactivados en la configuración del negocio.");
  const bruto = totales.lineas.reduce((a, l) => a.plus(l.bruto), D(0));
  const pct = porcentajeDescuento(bruto, descTotal);
  if (rol === "VENDEDOR" && pct.gt(config.limiteDescuentoVendedor) && !autorizadoPorId) {
    throw new ErrorNegocio(`El descuento (${pct.toDecimalPlaces(1)}%) supera el límite de ${config.limiteDescuentoVendedor}%. Hace falta la autorización de un encargado o administrador.`, { autorizacion: "requerida" });
  }
}

export async function crearVenta(e: CrearVentaEntrada): Promise<ResultadoVenta> {
  return db.$transaction(
    async (tx) => {
      // Regla 4: no se puede vender sin caja abierta.
      const caja = await cajaAbiertaDe(e.usuarioId, tx);
      if (!caja) throw new ErrorNegocio("Abrí tu caja para poder vender.");
      await bloquearCajaAbierta(tx, caja.id);

      const config = await tx.configuracion.findUniqueOrThrow({ where: { id: 1 } });

      let lineas: LineaResuelta[];
      let totales: ReturnType<typeof calcularBase>;
      let presupuestoId: number | null = null;

      if (e.presupuestoId) {
        // Conversión: se respetan los precios del presupuesto (regla 8) y se marca como convertido de forma atómica.
        const pres = await tx.presupuesto.findUnique({ where: { id: e.presupuestoId }, include: { items: { include: { producto: true } } } });
        if (!pres) throw new ErrorNegocio("El presupuesto no existe.");
        if (pres.estado !== "VIGENTE") throw new ErrorNegocio("El presupuesto ya no está vigente.");
        if (pres.vencimiento <= new Date()) throw new ErrorNegocio("El presupuesto está vencido. Armá uno nuevo con los precios de hoy.");
        const marcado = await tx.presupuesto.updateMany({ where: { id: pres.id, estado: "VIGENTE" }, data: { estado: "CONVERTIDO" } });
        if (marcado.count !== 1) throw new ErrorNegocio("El presupuesto ya fue convertido.");
        presupuestoId = pres.id;
        lineas = pres.items.map((it) => ({
          productoId: it.productoId,
          codigo: it.codigo,
          descripcion: it.descripcion,
          unidad: it.producto.unidad,
          cantidad: it.cantidad,
          precioUnitario: it.precioUnitario,
          costoUnitario: it.producto.costo, // el costo es el de hoy: es el costo de lo que se vende hoy
          alicuotaIva: it.alicuotaIva,
          descuentoLinea: it.descuentoLinea.gt(0) ? { tipo: "MONTO" as const, valor: it.descuentoLinea } : null,
        }));
        totales = calcularBase(lineas, pres.descuento.gt(0) ? { tipo: "MONTO", valor: pres.descuento } : null);
      } else {
        lineas = await resolverLineas(tx, e.items);
        totales = calcularBase(lineas, e.descuentoGeneral);
        controlarDescuentos(config, e.rol, e.autorizadoPorId, totales);
      }

      // Medios de pago
      const medios = await tx.medioPago.findMany({ where: { id: { in: e.pagos.map((p) => p.medioPagoId) } } });
      const medioPorId = new Map(medios.map((m) => [m.id, m]));
      for (const p of e.pagos) {
        const m = medioPorId.get(p.medioPagoId);
        if (!m || !m.activo) throw new ErrorNegocio("Uno de los medios de pago no está disponible.");
      }
      const aCuenta = e.pagos.some((p) => medioPorId.get(p.medioPagoId)!.tipo === "CUENTA_CORRIENTE");
      if (aCuenta && e.pagos.filter((p) => medioPorId.get(p.medioPagoId)!.tipo === "CUENTA_CORRIENTE").length > 1) throw new ErrorNegocio("Usá una sola línea de cuenta corriente.");
      let cliente: { id: number; nombre: string; limiteCredito: Decimal | null; activo: boolean } | null = null;
      if (e.clienteId) {
        cliente = await tx.cliente.findUnique({ where: { id: e.clienteId }, select: { id: true, nombre: true, limiteCredito: true, activo: true } });
        if (!cliente || !cliente.activo) throw new ErrorNegocio("El cliente elegido no está disponible.");
      }
      // Regla 10: la venta a cuenta corriente necesita un cliente registrado.
      if (aCuenta && !cliente) throw new ErrorNegocio("Para vender a cuenta corriente elegí un cliente registrado.");
      const cobro = calcularCobro(
        totales.totalBase,
        e.pagos.map((p) => {
          const m = medioPorId.get(p.medioPagoId)!;
          return { medioPagoId: m.id, tipo: m.tipo as TipoMedio, recargoPorcentaje: m.recargoPorcentaje, monto: p.monto, entregado: p.entregado };
        }),
        config.redondeoEfectivo,
      );
      if (cobro.total.lte(0)) throw new ErrorNegocio("El total de la venta tiene que ser mayor a cero.");

      // Límite de crédito: se bloquea al cliente para que dos ventas simultáneas no lo superen entre sí.
      const cargoCuenta = cobro.pagos.filter((p) => p.tipo === "CUENTA_CORRIENTE").reduce((a, p) => a.plus(p.monto), D(0));
      if (cliente && cargoCuenta.gt(0)) {
        await bloquearCliente(tx, cliente.id);
        const actual = await tx.cliente.findUniqueOrThrow({ where: { id: cliente.id }, select: { saldo: true } });
        if (cliente.limiteCredito && actual.saldo.plus(cargoCuenta).gt(cliente.limiteCredito) && !e.autorizadoPorId) {
          throw new ErrorNegocio(
            `La venta supera el límite de crédito de ${cliente.nombre} (límite ${cliente.limiteCredito.toFixed(2)}, debe ${actual.saldo.toFixed(2)}). Hace falta la autorización de un encargado o administrador.`,
            { autorizacion: "requerida" },
          );
        }
      }

      const comprobante = normalizarComprobanteManual(e.comprobante ?? {});
      const numero = await siguienteNumero(tx, "venta");
      const venta = await tx.venta.create({
        data: {
          numero,
          clienteId: cliente?.id ?? null,
          usuarioId: e.usuarioId,
          cajaId: caja.id,
          subtotal: totales.subtotal,
          descuento: totales.descuentoGeneral,
          recargo: cobro.recargo,
          redondeo: cobro.redondeo,
          total: cobro.total,
          tipoComprobante: comprobante?.tipo ?? null,
          puntoVenta: comprobante?.puntoVenta ?? null,
          numeroComprobante: comprobante?.numero ?? null,
          observaciones: e.observaciones?.trim() || null,
          presupuestoId,
          items: {
            create: lineas.map((l, i) => ({
              productoId: l.productoId,
              codigo: l.codigo,
              descripcion: l.descripcion,
              cantidad: l.cantidad,
              precioUnitario: l.precioUnitario,
              descuentoLinea: totales.lineas[i].descuentoLinea,
              descuentoGeneral: totales.lineas[i].descuentoGeneral,
              neto: totales.lineas[i].neto,
              costoUnitario: l.costoUnitario, // regla 7
              alicuotaIva: l.alicuotaIva, // regla 12
            })),
          },
          pagos: {
            create: cobro.pagos.map((p) => ({
              medioPagoId: p.medioPagoId,
              monto: p.monto,
              recargo: p.recargo,
              entregado: p.entregado,
              vuelto: p.vuelto,
              comision: redondear2(p.monto.mul(medioPorId.get(p.medioPagoId)!.comisionPorcentaje).div(100)),
            })),
          },
        },
      });

      // Stock (reglas 5 y 6): el descuento es atómico en la base; si el saldo queda negativo y está bloqueado, se revierte todo.
      const advertenciasStock: ResultadoVenta["advertenciasStock"] = [];
      for (const l of lineas) {
        const mov = await moverStock(tx, { productoId: l.productoId, cantidad: l.cantidad.neg(), tipo: "VENTA", usuarioId: e.usuarioId, referencia: `venta:${venta.id}` });
        if (mov.saldo.isNegative()) {
          if (!config.permitirStockNegativo) throw new ErrorNegocio(`No hay stock suficiente de "${l.descripcion}".`);
          advertenciasStock.push({ producto: l.descripcion, stock: mov.saldo.toString() });
        }
      }

      // Caja: entra lo que se aplica a la venta; el vuelto no entra (regla 3).
      for (const p of cobro.pagos) {
        if (p.tipo === "CUENTA_CORRIENTE") continue; // no entra plata: queda como deuda del cliente
        await registrarMovimientoCaja(tx, { cajaId: caja.id, tipo: "INGRESO", origen: "VENTA", medioPagoId: p.medioPagoId, monto: p.monto, usuarioId: e.usuarioId, ventaId: venta.id, descripcion: `Venta ${String(numero).padStart(8, "0")}` });
      }

      if (cliente && cargoCuenta.gt(0)) {
        await movimientoCuentaCliente(tx, { clienteId: cliente.id, tipo: "CARGO", monto: cargoCuenta, usuarioId: e.usuarioId, ventaId: venta.id, descripcion: `Venta ${String(numero).padStart(8, "0")}` });
        if (e.autorizadoPorId && cliente.limiteCredito) {
          await registrarAuditoria({ usuarioId: e.autorizadoPorId, accion: "limite_credito_autorizado", entidad: "venta", entidadId: venta.id, nuevo: { clienteId: cliente.id, cargo: cargoCuenta.toFixed(2) } }, tx);
        }
      }

      if (e.autorizadoPorId && (!totales.descuentoGeneral.isZero() || totales.lineas.some((l) => l.descuentoLinea.gt(0)))) {
        await registrarAuditoria({ usuarioId: e.autorizadoPorId, accion: "descuento_autorizado", entidad: "venta", entidadId: venta.id, nuevo: { vendedorId: e.usuarioId, descuento: totales.descuentoGeneral.toFixed(2) } }, tx);
      }

      const vuelto = cobro.pagos.reduce((a, p) => a.plus(p.vuelto), D(0));
      return { ventaId: venta.id, numero, total: cobro.total.toFixed(2), vuelto: vuelto.toFixed(2), advertenciasStock };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

/* ------------------------------ Anulaciones y devoluciones ------------------------------ */

async function bloquearVenta(tx: Tx, ventaId: number) {
  const f = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM ventas WHERE id = ${ventaId} FOR UPDATE`;
  if (f.length === 0) throw new ErrorNegocio("La venta no existe.");
}

/** Cuánto se puede reintegrar todavía por cada medio: lo cobrado menos lo ya devuelto. */
async function disponiblePorMedio(tx: Tx, ventaId: number): Promise<Map<number, Decimal>> {
  const pagos = await tx.ventaPago.findMany({ where: { ventaId } });
  const devs = await tx.devolucion.findMany({ where: { ventaId } });
  const mapa = new Map<number, Decimal>();
  for (const p of pagos) mapa.set(p.medioPagoId, (mapa.get(p.medioPagoId) ?? D(0)).plus(p.monto));
  for (const d of devs) mapa.set(d.medioPagoId, (mapa.get(d.medioPagoId) ?? D(0)).minus(d.total));
  return mapa;
}

/**
 * Anulación total (regla 1: nada se borra). Reintegra el stock que no se hubiera devuelto ya y genera los
 * movimientos de caja inversos. El reintegro sale de la caja abierta de quien anula.
 */
export async function anularVenta(args: { ventaId: number; usuarioId: number; motivo: string }) {
  const motivo = args.motivo.trim();
  if (motivo.length < 3) throw new ErrorNegocio("Indicá el motivo de la anulación.", { motivo: "Obligatorio." });
  return db.$transaction(async (tx) => {
    const caja = await cajaAbiertaDe(args.usuarioId, tx);
    if (!caja) throw new ErrorNegocio("Abrí tu caja para anular: el reintegro sale de tu caja.");
    await bloquearCajaAbierta(tx, caja.id);
    await bloquearVenta(tx, args.ventaId);
    const venta = await tx.venta.findUniqueOrThrow({ where: { id: args.ventaId }, include: { items: true } });
    if (venta.estado === "ANULADA") throw new ErrorNegocio("La venta ya está anulada.");

    for (const it of venta.items) {
      const resto = it.cantidad.minus(it.cantidadDevuelta);
      if (resto.gt(0)) await moverStock(tx, { productoId: it.productoId, cantidad: resto, tipo: "ANULACION", usuarioId: args.usuarioId, motivo, referencia: `venta:${venta.id}` });
    }
    const disponible = await disponiblePorMedio(tx, venta.id);
    const tiposMedio = new Map((await tx.medioPago.findMany({ where: { id: { in: [...disponible.keys()] } } })).map((m) => [m.id, m.tipo]));
    for (const [medioPagoId, monto] of disponible) {
      if (monto.gt(0) && tiposMedio.get(medioPagoId) === "CUENTA_CORRIENTE") {
        // Lo que quedó a cuenta no pasó por la caja: se descuenta de la deuda del cliente.
        if (venta.clienteId) await movimientoCuentaCliente(tx, { clienteId: venta.clienteId, tipo: "AJUSTE", monto: monto.neg(), usuarioId: args.usuarioId, ventaId: venta.id, descripcion: `Anulación venta ${String(venta.numero).padStart(8, "0")}` });
      } else if (monto.gt(0)) {
        await registrarMovimientoCaja(tx, { cajaId: caja.id, tipo: "EGRESO", origen: "ANULACION_VENTA", medioPagoId, monto, usuarioId: args.usuarioId, ventaId: venta.id, descripcion: `Anulación venta ${String(venta.numero).padStart(8, "0")}` });
      }
    }
    await tx.venta.update({ where: { id: venta.id }, data: { estado: "ANULADA", anuladaEn: new Date(), anuladaPorId: args.usuarioId, motivoAnulacion: motivo } });
    await registrarAuditoria({ usuarioId: args.usuarioId, accion: "anulacion_venta", entidad: "venta", entidadId: venta.id, anterior: { estado: "CONFIRMADA", total: venta.total.toFixed(2) }, nuevo: { estado: "ANULADA", motivo } }, tx);
  });
}

/** Devolución parcial: reintegra stock y dinero de los ítems indicados. */
export async function devolverItems(args: {
  ventaId: number;
  usuarioId: number;
  items: { ventaItemId: number; cantidad: Numerico }[];
  medioPagoId: number;
  motivo: string;
}) {
  const motivo = args.motivo.trim();
  if (motivo.length < 3) throw new ErrorNegocio("Indicá el motivo de la devolución.", { motivo: "Obligatorio." });
  const pedidos = args.items.filter((i) => D(i.cantidad).gt(0));
  if (pedidos.length === 0) throw new ErrorNegocio("Indicá qué productos se devuelven.");
  return db.$transaction(async (tx) => {
    const caja = await cajaAbiertaDe(args.usuarioId, tx);
    if (!caja) throw new ErrorNegocio("Abrí tu caja para registrar la devolución: el reintegro sale de tu caja.");
    await bloquearCajaAbierta(tx, caja.id);
    await bloquearVenta(tx, args.ventaId);
    const venta = await tx.venta.findUniqueOrThrow({ where: { id: args.ventaId }, include: { items: true } });
    if (venta.estado !== "CONFIRMADA") throw new ErrorNegocio("La venta está anulada: no admite devoluciones.");

    let total = D(0);
    const detalle: { ventaItemId: number; productoId: number; cantidad: Decimal; monto: Decimal }[] = [];
    for (const p of pedidos) {
      const it = venta.items.find((x) => x.id === p.ventaItemId);
      if (!it) throw new ErrorNegocio("Un producto no pertenece a esta venta.");
      const cantidad = D(p.cantidad);
      if (cantidad.decimalPlaces() > 3) throw new ErrorNegocio("Cantidad inválida.");
      if (cantidad.plus(it.cantidadDevuelta).gt(it.cantidad)) throw new ErrorNegocio(`No se puede devolver más de lo vendido de "${it.descripcion}".`);
      // Si se devuelve todo lo que queda, se reintegra exactamente el resto (sin perder centavos por redondeo).
      const esLoQueQueda = cantidad.plus(it.cantidadDevuelta).equals(it.cantidad);
      const monto = esLoQueQueda ? it.neto.minus(it.montoDevuelto) : redondear2(it.neto.mul(cantidad).div(it.cantidad));
      detalle.push({ ventaItemId: it.id, productoId: it.productoId, cantidad, monto });
      total = total.plus(monto);
    }
    const disponible = (await disponiblePorMedio(tx, venta.id)).get(args.medioPagoId) ?? D(0);
    if (total.gt(disponible)) {
      throw new ErrorNegocio(disponible.lte(0) ? "Esa venta no se cobró con el medio elegido." : `Con ese medio solo se pueden reintegrar $ ${disponible.toFixed(2)}. Elegí otro medio.`);
    }

    const dev = await tx.devolucion.create({ data: { ventaId: venta.id, usuarioId: args.usuarioId, cajaId: caja.id, medioPagoId: args.medioPagoId, total, motivo } });
    for (const d of detalle) {
      await tx.devolucionItem.create({ data: { devolucionId: dev.id, ventaItemId: d.ventaItemId, cantidad: d.cantidad, monto: d.monto } });
      await tx.ventaItem.update({ where: { id: d.ventaItemId }, data: { cantidadDevuelta: { increment: d.cantidad }, montoDevuelto: { increment: d.monto } } });
      await moverStock(tx, { productoId: d.productoId, cantidad: d.cantidad, tipo: "DEVOLUCION", usuarioId: args.usuarioId, motivo, referencia: `venta:${venta.id}` });
    }
    const medioDev = await tx.medioPago.findUniqueOrThrow({ where: { id: args.medioPagoId } });
    if (total.gt(0) && medioDev.tipo === "CUENTA_CORRIENTE") {
      if (venta.clienteId) await movimientoCuentaCliente(tx, { clienteId: venta.clienteId, tipo: "AJUSTE", monto: total.neg(), usuarioId: args.usuarioId, ventaId: venta.id, descripcion: `Devolución venta ${String(venta.numero).padStart(8, "0")}` });
    } else if (total.gt(0)) {
      await registrarMovimientoCaja(tx, { cajaId: caja.id, tipo: "EGRESO", origen: "DEVOLUCION", medioPagoId: args.medioPagoId, monto: total, usuarioId: args.usuarioId, ventaId: venta.id, devolucionId: dev.id, descripcion: `Devolución venta ${String(venta.numero).padStart(8, "0")}` });
    }
    await registrarAuditoria({ usuarioId: args.usuarioId, accion: "devolucion_venta", entidad: "venta", entidadId: venta.id, nuevo: { devolucionId: dev.id, total: total.toFixed(2), motivo } }, tx);
    return { devolucionId: dev.id, total: total.toFixed(2) };
  });
}

/* ------------------------------------ Presupuestos ------------------------------------ */

export async function crearPresupuesto(e: {
  usuarioId: number;
  rol: Rol;
  items: ItemEntrada[];
  descuentoGeneral?: Descuento | null;
  clienteNombre?: string | null;
  observaciones?: string | null;
  diasVigencia?: number | null;
  autorizadoPorId?: number | null;
}) {
  return db.$transaction(async (tx) => {
    const config = await tx.configuracion.findUniqueOrThrow({ where: { id: 1 } });
    const lineas = await resolverLineas(tx, e.items);
    const totales = calcularBase(lineas, e.descuentoGeneral);
    controlarDescuentos(config, e.rol, e.autorizadoPorId, totales);
    if (totales.totalBase.lte(0)) throw new ErrorNegocio("El total del presupuesto tiene que ser mayor a cero.");
    const dias = Math.min(Math.max(Math.trunc(e.diasVigencia ?? config.diasVencimientoPresupuesto), 1), 365);
    const vencimiento = rangoDiaAR(sumarDias(hoyAR(), dias)).hasta; // vale hasta el final de ese día
    const numero = await siguienteNumero(tx, "presupuesto");
    const pres = await tx.presupuesto.create({
      data: {
        numero,
        vencimiento,
        usuarioId: e.usuarioId,
        clienteNombre: e.clienteNombre?.trim() || null,
        observaciones: e.observaciones?.trim() || null,
        subtotal: totales.subtotal,
        descuento: totales.descuentoGeneral,
        total: totales.totalBase,
        items: {
          create: lineas.map((l, i) => ({
            productoId: l.productoId,
            codigo: l.codigo,
            descripcion: l.descripcion,
            cantidad: l.cantidad,
            precioUnitario: l.precioUnitario,
            descuentoLinea: totales.lineas[i].descuentoLinea,
            descuentoGeneral: totales.lineas[i].descuentoGeneral,
            neto: totales.lineas[i].neto,
            alicuotaIva: l.alicuotaIva,
          })),
        },
      },
    });
    return { presupuestoId: pres.id, numero };
  });
}

export async function anularPresupuesto(presupuestoId: number, usuarioId: number) {
  const r = await db.presupuesto.updateMany({ where: { id: presupuestoId, estado: "VIGENTE" }, data: { estado: "ANULADO" } });
  if (r.count !== 1) throw new ErrorNegocio("Solo se pueden anular presupuestos vigentes.");
  await registrarAuditoria({ usuarioId, accion: "anulacion_presupuesto", entidad: "presupuesto", entidadId: presupuestoId });
}

/** "Vencido" no es un estado guardado: es un presupuesto vigente cuya fecha ya pasó. */
export function estadoPresupuestoVisible(p: { estado: string; vencimiento: Date }): "VIGENTE" | "VENCIDO" | "CONVERTIDO" | "ANULADO" {
  if (p.estado === "VIGENTE" && p.vencimiento <= new Date()) return "VENCIDO";
  return p.estado as "VIGENTE" | "CONVERTIDO" | "ANULADO";
}

/* -------------------------------------- Búsqueda -------------------------------------- */

export interface ProductoVenta {
  id: number;
  codigo: string;
  nombre: string;
  unidad: UnidadMedida;
  precio: string | null;
  stock: string;
}

/** Búsqueda para la pantalla de venta: por nombre, código interno o código de barras exacto. */
export async function buscarProductosVenta(q: string, limite = 10): Promise<ProductoVenta[]> {
  const palabras = q.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];
  const general = await db.listaPrecio.findFirst({ where: { esGeneral: true } });
  const productos = await db.producto.findMany({
    where: {
      activo: true,
      AND: palabras.map((w) => ({
        OR: [
          { nombre: { contains: w, mode: "insensitive" as const } },
          { codigo: { contains: w, mode: "insensitive" as const } },
          { codigosBarra: { some: { codigo: w } } },
        ],
      })),
    },
    orderBy: [{ nombre: "asc" }],
    take: limite,
    include: { precios: { where: { listaId: general?.id ?? -1 } } },
  });
  return productos.map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, precio: p.precios[0]?.precio.toFixed(2) ?? null, stock: p.stockActual.toString() }));
}

export interface ProductoCatalogo extends ProductoVenta {
  barras: string[];
}

/**
 * Todos los productos activos con su precio de la lista general, para que la pantalla de venta
 * busque en el navegador (instantáneo, sin viajar al servidor en cada letra).
 * El servidor igual vuelve a resolver precios y stock al confirmar la venta.
 */
export async function catalogoVenta(): Promise<ProductoCatalogo[]> {
  const general = await db.listaPrecio.findFirst({ where: { esGeneral: true } });
  const productos = await db.producto.findMany({
    where: { activo: true },
    orderBy: { nombre: "asc" },
    include: { precios: { where: { listaId: general?.id ?? -1 } }, codigosBarra: { select: { codigo: true } } },
  });
  return productos.map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, precio: p.precios[0]?.precio.toFixed(2) ?? null, stock: p.stockActual.toString(), barras: p.codigosBarra.map((b) => b.codigo) }));
}

export { montoDescuento };
