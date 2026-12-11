import { Prisma } from "@prisma/client";

export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;
export type Numerico = Prisma.Decimal | string | number;

export const D = (v: Numerico | null | undefined): Prisma.Decimal =>
  new Prisma.Decimal(v === null || v === undefined || v === "" ? 0 : v);

/** Redondeo comercial a 2 decimales (mitad hacia arriba). */
export function redondear2(v: Numerico): Prisma.Decimal {
  return D(v).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/** Redondea al múltiplo indicado (ej. $10). Con múltiplo 0 solo redondea a 2 decimales. */
export function redondearAlMultiplo(v: Numerico, multiplo: Numerico): Prisma.Decimal {
  const m = D(multiplo);
  if (m.lte(0)) return redondear2(v);
  return D(v).div(m).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).mul(m);
}

/** Precio = costo + margen %, redondeado a 2 decimales. */
export function precioPorMargen(costo: Numerico, margenPorcentaje: Numerico): Prisma.Decimal {
  return redondear2(D(costo).mul(D(100).plus(D(margenPorcentaje)).div(100)));
}

/** Margen % que representa un precio sobre un costo (null si el costo es 0). */
export function margenDePrecio(costo: Numerico, precio: Numerico): Prisma.Decimal | null {
  const c = D(costo);
  if (c.lte(0)) return null;
  return D(precio).div(c).minus(1).mul(100).toDecimalPlaces(2);
}

function agruparMiles(entero: string): string {
  return entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** 1234.5 -> "1.234,50" (sin símbolo). */
export function formatoNumero(v: Numerico | null | undefined, decimales = 2): string {
  const d = D(v).toDecimalPlaces(decimales, Prisma.Decimal.ROUND_HALF_UP);
  const negativo = d.isNegative() && !d.isZero();
  const [entero, fraccion = ""] = d.abs().toFixed(decimales).split(".");
  const cuerpo = agruparMiles(entero) + (decimales > 0 ? "," + fraccion : "");
  return (negativo ? "-" : "") + cuerpo;
}

/** 1234.5 -> "$ 1.234,50". */
export function formatoARS(v: Numerico | null | undefined): string {
  const s = formatoNumero(v, 2);
  return s.startsWith("-") ? `-$ ${s.slice(1)}` : `$ ${s}`;
}

/** Cantidades: hasta 3 decimales, sin ceros sobrantes ("2", "0,5", "1,25"). */
export function formatoCantidad(v: Numerico | null | undefined): string {
  const d = D(v).toDecimalPlaces(3, Prisma.Decimal.ROUND_HALF_UP);
  const [entero, fraccion = ""] = d.abs().toFixed(3).split(".");
  const f = fraccion.replace(/0+$/, "");
  const cuerpo = agruparMiles(entero) + (f ? "," + f : "");
  return (d.isNegative() && !d.isZero() ? "-" : "") + cuerpo;
}

/**
 * Interpreta números escritos a la argentina ("1.234,56", "1234,56", "$ 1.234,56")
 * o a la inglesa ("1234.56"). Devuelve null si no es un número válido.
 * Un punto seguido de exactamente 3 dígitos se toma como separador de miles ("1.500" = 1500).
 */
export function parsearNumero(texto: unknown): Prisma.Decimal | null {
  if (texto === null || texto === undefined) return null;
  if (typeof texto === "number") return Number.isFinite(texto) ? D(texto) : null;
  let s = String(texto).trim().replace(/[$\s ]/g, "").replace(/%$/, "");
  if (s === "") return null;
  let negativo = false;
  if (s.startsWith("-")) {
    negativo = true;
    s = s.slice(1);
  }
  if (!/^[\d.,]+$/.test(s)) return null;
  const ultimaComa = s.lastIndexOf(",");
  const ultimoPunto = s.lastIndexOf(".");
  if (ultimaComa !== -1 && ultimoPunto !== -1) {
    // el último separador es el decimal
    if (ultimaComa > ultimoPunto) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (ultimaComa !== -1) {
    if ((s.match(/,/g) ?? []).length > 1) return null;
    s = s.replace(",", ".");
  } else if (ultimoPunto !== -1) {
    const puntos = (s.match(/\./g) ?? []).length;
    if (puntos > 1 || /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace(/\./g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const d = D(s);
  return negativo ? d.neg() : d;
}
