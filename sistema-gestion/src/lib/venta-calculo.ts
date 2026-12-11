import { D, redondear2, redondearAlMultiplo, type Decimal, type Numerico } from "@/lib/dinero";

/** Cálculo de totales de una venta o presupuesto. Puro (sin base de datos): lo usan el servidor y la pantalla. */

export type Descuento = { tipo: "PORCENTAJE" | "MONTO"; valor: Numerico };

export interface LineaEntrada {
  cantidad: Numerico;
  precioUnitario: Numerico; // IVA incluido
  descuentoLinea?: Descuento | null;
}

export interface LineaCalculada {
  cantidad: Decimal;
  precioUnitario: Decimal;
  bruto: Decimal; // cantidad × precio, redondeado a 2 decimales
  descuentoLinea: Decimal;
  descuentoGeneral: Decimal; // parte prorrateada del descuento general
  neto: Decimal; // bruto − descuentos
}

export interface TotalesBase {
  lineas: LineaCalculada[];
  subtotal: Decimal; // suma de las líneas con su descuento de línea
  descuentoGeneral: Decimal;
  totalBase: Decimal; // subtotal − descuento general (sin recargos ni redondeo)
}

/** Monto de un descuento sobre una base, nunca mayor que la base ni negativo. */
export function montoDescuento(base: Numerico, d?: Descuento | null): Decimal {
  if (!d) return D(0);
  const valor = D(d.valor);
  if (valor.lte(0)) return D(0);
  const monto = d.tipo === "PORCENTAJE" ? redondear2(D(base).mul(valor).div(100)) : redondear2(valor);
  const tope = D(base);
  return monto.gt(tope) ? tope : monto;
}

/** Porcentaje que representa un descuento sobre una base (para controlar el límite de descuento). */
export function porcentajeDescuento(base: Numerico, monto: Numerico): Decimal {
  const b = D(base);
  return b.lte(0) ? D(0) : D(monto).div(b).mul(100);
}

export function calcularBase(entradas: LineaEntrada[], descuentoGeneral?: Descuento | null): TotalesBase {
  const lineas: LineaCalculada[] = entradas.map((e) => {
    const cantidad = D(e.cantidad);
    const precioUnitario = D(e.precioUnitario);
    const bruto = redondear2(cantidad.mul(precioUnitario));
    const descuentoLinea = montoDescuento(bruto, e.descuentoLinea);
    return { cantidad, precioUnitario, bruto, descuentoLinea, descuentoGeneral: D(0), neto: bruto.minus(descuentoLinea) };
  });
  const subtotal = lineas.reduce((a, l) => a.plus(l.neto), D(0));
  const descuento = montoDescuento(subtotal, descuentoGeneral);

  // El descuento general se reparte entre las líneas en proporción a su importe; el resto de centavos va a la última.
  if (descuento.gt(0) && subtotal.gt(0)) {
    let repartido = D(0);
    lineas.forEach((l, i) => {
      const parte = i === lineas.length - 1 ? descuento.minus(repartido) : redondear2(descuento.mul(l.neto).div(subtotal));
      l.descuentoGeneral = parte;
      l.neto = l.neto.minus(parte);
      repartido = repartido.plus(parte);
    });
  }
  return { lineas, subtotal, descuentoGeneral: descuento, totalBase: subtotal.minus(descuento) };
}

export type TipoMedio = "EFECTIVO" | "DEBITO" | "CREDITO" | "TRANSFERENCIA" | "QR" | "CUENTA_CORRIENTE";

export interface PagoEntrada {
  medioPagoId: number;
  tipo: TipoMedio;
  recargoPorcentaje: Numerico;
  /** Parte del total (sin recargo) que se cubre con este medio. */
  monto: Numerico;
  /** Solo efectivo: lo que entrega el cliente. Si es mayor que el monto, la diferencia es vuelto. */
  entregado?: Numerico | null;
}

export interface PagoCalculado {
  medioPagoId: number;
  tipo: TipoMedio;
  base: Decimal;
  recargo: Decimal;
  monto: Decimal; // base + recargo: lo que se aplica a la venta y entra en la caja
  entregado: Decimal;
  vuelto: Decimal;
}

export class ErrorCalculo extends Error {}

export interface ResultadoCobro {
  pagos: PagoCalculado[];
  recargo: Decimal;
  redondeo: Decimal;
  total: Decimal;
}

/**
 * Redondeo de efectivo (regla 13): si TODA la venta se paga en efectivo y hay un múltiplo configurado,
 * el total se redondea a ese múltiplo.
 */
export function redondeoEfectivo(totalBase: Numerico, tipos: TipoMedio[], multiplo: Numerico): Decimal {
  if (tipos.length === 0 || !tipos.every((t) => t === "EFECTIVO") || D(multiplo).lte(0)) return D(0);
  return redondearAlMultiplo(totalBase, multiplo).minus(totalBase);
}

/** Monto base a cubrir con los pagos (total de la venta + redondeo de efectivo si corresponde). */
export function aCubrir(totalBase: Numerico, tipos: TipoMedio[], multiplo: Numerico): Decimal {
  return D(totalBase).plus(redondeoEfectivo(totalBase, tipos, multiplo));
}

/**
 * Valida y calcula los pagos (regla 3: la suma de los pagos debe ser igual al total;
 * si en efectivo se entrega de más, la diferencia es vuelto y no entra a la caja).
 */
export function calcularCobro(totalBase: Numerico, pagos: PagoEntrada[], multiploRedondeo: Numerico = 0): ResultadoCobro {
  if (pagos.length === 0) throw new ErrorCalculo("Elegí al menos un medio de pago.");
  const redondeo = redondeoEfectivo(totalBase, pagos.map((p) => p.tipo), multiploRedondeo);
  const objetivo = D(totalBase).plus(redondeo);

  const calculados: PagoCalculado[] = pagos.map((p) => {
    const base = redondear2(p.monto);
    if (base.lte(0)) throw new ErrorCalculo("Los montos de pago tienen que ser mayores a cero.");
    const recargo = redondear2(base.mul(D(p.recargoPorcentaje)).div(100));
    const monto = base.plus(recargo);
    let entregado = monto;
    let vuelto = D(0);
    if (p.tipo === "EFECTIVO" && p.entregado !== undefined && p.entregado !== null && String(p.entregado) !== "") {
      entregado = redondear2(p.entregado);
      if (entregado.lt(monto)) throw new ErrorCalculo("El efectivo entregado es menor al monto a cobrar.");
      vuelto = entregado.minus(monto);
    }
    return { medioPagoId: p.medioPagoId, tipo: p.tipo, base, recargo, monto, entregado, vuelto };
  });

  const sumaBase = calculados.reduce((a, p) => a.plus(p.base), D(0));
  if (!sumaBase.equals(objetivo)) {
    throw new ErrorCalculo(
      sumaBase.lt(objetivo) ? "Los pagos no cubren el total de la venta." : "Los pagos superan el total de la venta. Si es efectivo, cargá el monto entregado para calcular el vuelto.",
    );
  }
  const recargo = calculados.reduce((a, p) => a.plus(p.recargo), D(0));
  return { pagos: calculados, recargo, redondeo, total: objetivo.plus(recargo) };
}
