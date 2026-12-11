import { Prisma } from "@prisma/client";
import type { Rol } from "@prisma/client";
import { db } from "@/lib/db";
import { D, formatoARS, formatoCantidad, type Decimal } from "@/lib/dinero";
import { formatoFecha, hoyAR, rangoDiaAR, sumarDias, ZONA_HORARIA } from "@/lib/fecha";
import { puede } from "@/lib/permisos";
import { ETIQUETA_ORIGEN_CAJA } from "@/lib/etiquetas";
import { ETIQUETA_CATEGORIA_GASTO } from "@/lib/gastos-categorias";
import { listarDeudores } from "@/lib/deudores";

/* -------------------------------------------------------------------------- */
/*  Tipos                                                                      */
/* -------------------------------------------------------------------------- */

export type TipoColumna = "texto" | "dinero" | "numero" | "cantidad" | "porcentaje" | "fecha";

export interface Columna {
  clave: string;
  titulo: string;
  tipo: TipoColumna;
  /** Si es true, se muestra la suma de la columna al pie. */
  totalizar?: boolean;
}

/** Los números se guardan como texto con punto decimal ("1234.50") para no perder precisión. */
export type Fila = Record<string, string | null>;

export interface ResultadoReporte {
  columnas: Columna[];
  filas: Fila[];
  /** Datos sueltos para mostrar arriba (totales, resultado, etc.). */
  resumen: { etiqueta: string; valor: string; tipo: TipoColumna }[];
  nota?: string;
}

export interface ContextoReporte {
  desde: string; // AAAA-MM-DD
  hasta: string;
  usuario: { id: number; rol: Rol };
}

export interface DefinicionReporte {
  clave: string;
  titulo: string;
  descripcion: string;
  grupo: "Ventas" | "Ganancia" | "Stock" | "Cuentas" | "Caja y gastos";
  /** Si usa el filtro de fechas (los de "foto de hoy", como el valor del stock, no lo usan). */
  conFechas: boolean;
  /** Los que muestran costos o ganancias solo los ven el administrador y el encargado. */
  soloGestion: boolean;
  ejecutar: (c: ContextoReporte) => Promise<ResultadoReporte>;
}

/* -------------------------------------------------------------------------- */
/*  Utilidades                                                                 */
/* -------------------------------------------------------------------------- */

const num = (v: unknown): string => (v === null || v === undefined ? "0" : D(v as never).toString());
const txt = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

export function fechaValida(s: string | undefined | null): s is string {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

/** Período por defecto: desde el 1° del mes hasta hoy. */
export function periodoPorDefecto(ahora: Date = new Date()): { desde: string; hasta: string } {
  const hoy = hoyAR(ahora);
  return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy };
}

export function normalizarPeriodo(desde?: string | null, hasta?: string | null): { desde: string; hasta: string } {
  const def = periodoPorDefecto();
  let d = fechaValida(desde) ? desde : def.desde;
  let h = fechaValida(hasta) ? hasta : def.hasta;
  if (d > h) [d, h] = [h, d];
  return { desde: d, hasta: h };
}

export function atajosDePeriodo(ahora: Date = new Date()): { etiqueta: string; desde: string; hasta: string }[] {
  const hoy = hoyAR(ahora);
  const ayer = sumarDias(hoy, -1);
  const lunes = sumarDias(hoy, -((new Date(`${hoy}T12:00:00Z`).getUTCDay() + 6) % 7));
  const primeroMes = `${hoy.slice(0, 8)}01`;
  const finMesPasado = sumarDias(primeroMes, -1);
  return [
    { etiqueta: "Hoy", desde: hoy, hasta: hoy },
    { etiqueta: "Ayer", desde: ayer, hasta: ayer },
    { etiqueta: "Esta semana", desde: lunes, hasta: hoy },
    { etiqueta: "Este mes", desde: primeroMes, hasta: hoy },
    { etiqueta: "Mes pasado", desde: `${finMesPasado.slice(0, 8)}01`, hasta: finMesPasado },
  ];
}

const sinCero = (d: Decimal) => (d.isZero() ? D(0) : d);

/** Formatea un valor de una columna para mostrarlo en pantalla. */
export function formatearValor(valor: string | null, tipo: TipoColumna): string {
  if (valor === null || valor === "") return "—";
  switch (tipo) {
    case "dinero":
      return formatoARS(valor);
    case "cantidad":
      return formatoCantidad(valor);
    case "numero":
      return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(Number(valor));
    case "porcentaje":
      return `${new Intl.NumberFormat("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(valor))} %`;
    case "fecha":
      return /^\d{4}-\d{2}-\d{2}/.test(valor) ? formatoFecha(`${valor.slice(0, 10)}T12:00:00Z`) : valor;
    default:
      return valor;
  }
}

export function totalesDe(r: ResultadoReporte): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of r.columnas) {
    if (!c.totalizar) continue;
    out[c.clave] = r.filas.reduce((a, f) => a.plus(D(f[c.clave] ?? 0)), D(0)).toString();
  }
  return out;
}

const pct = (parte: Decimal, total: Decimal): string => (total.isZero() ? "0" : parte.div(total).mul(100).toDecimalPlaces(1).toString());

/* -------------------------------------------------------------------------- */
/*  Ventas netas (base de casi todos los reportes)                             */
/* -------------------------------------------------------------------------- */

/**
 * Una fila por venta confirmada del período, con sus devoluciones, costo y comisiones.
 * - bruto: total de la venta; dev: lo devuelto; neto = bruto − dev.
 * - costo: costo guardado al vender de lo que NO se devolvió.
 * - comision: lo que cobran los medios de pago (guardado al vender).
 * Las devoluciones se descuentan de la venta original, aunque se hayan hecho otro día.
 */
function ventasNetas(desde: string, hasta: string, usuarioId?: number): Prisma.Sql {
  const r = rangoDiaAR(desde, hasta);
  return Prisma.sql`
    vn AS (
      SELECT v.id, v.numero, v."usuarioId", v."clienteId", v."creadoEn", v.total AS bruto,
             COALESCE(d.dev, 0) AS dev,
             v.total - COALESCE(d.dev, 0) AS neto,
             COALESCE(i.costo, 0) AS costo,
             COALESCE(p.com, 0) AS comision
        FROM ventas v
        LEFT JOIN (SELECT "ventaId", SUM(total) AS dev FROM devoluciones GROUP BY "ventaId") d ON d."ventaId" = v.id
        LEFT JOIN (SELECT "ventaId", SUM((cantidad - "cantidadDevuelta") * "costoUnitario") AS costo FROM ventas_items GROUP BY "ventaId") i ON i."ventaId" = v.id
        LEFT JOIN (SELECT "ventaId", SUM(comision) AS com FROM ventas_pagos GROUP BY "ventaId") p ON p."ventaId" = v.id
       WHERE v.estado = 'CONFIRMADA'
         AND v."creadoEn" >= ${r.desde} AND v."creadoEn" < ${r.hasta}
         ${usuarioId ? Prisma.sql`AND v."usuarioId" = ${usuarioId}` : Prisma.empty}
    )`;
}

const DIA_AR = Prisma.raw(`(vn."creadoEn" AT TIME ZONE '${ZONA_HORARIA}')::date`);

export interface TotalesVentas {
  cantidad: number;
  bruto: Decimal;
  devoluciones: Decimal;
  neto: Decimal;
  costo: Decimal;
  comision: Decimal;
}

export async function totalesVentas(desde: string, hasta: string, usuarioId?: number): Promise<TotalesVentas> {
  const [f] = await db.$queryRaw<{ cantidad: bigint; bruto: unknown; dev: unknown; neto: unknown; costo: unknown; comision: unknown }[]>`
    WITH ${ventasNetas(desde, hasta, usuarioId)}
    SELECT COUNT(*) AS cantidad, COALESCE(SUM(bruto),0) AS bruto, COALESCE(SUM(dev),0) AS dev, COALESCE(SUM(neto),0) AS neto,
           COALESCE(SUM(costo),0) AS costo, COALESCE(SUM(comision),0) AS comision FROM vn`;
  return { cantidad: Number(f.cantidad), bruto: D(f.bruto as never), devoluciones: D(f.dev as never), neto: D(f.neto as never), costo: D(f.costo as never), comision: D(f.comision as never) };
}

export async function totalGastos(desde: string, hasta: string): Promise<Decimal> {
  const s = await db.gasto.aggregate({ where: { anuladoEn: null, fecha: { gte: new Date(`${desde}T00:00:00Z`), lte: new Date(`${hasta}T00:00:00Z`) } }, _sum: { monto: true } });
  return D(s._sum.monto ?? 0);
}

/* -------------------------------------------------------------------------- */
/*  Tablero de inicio                                                          */
/* -------------------------------------------------------------------------- */

export interface Tablero {
  hoy: TotalesVentas;
  mes: TotalesVentas;
  /** Mismo tramo del mes anterior (del 1 al mismo día), para comparar parejo. */
  mesAnteriorParejo: TotalesVentas;
  variacionPct: string | null;
  ticketPromedioMes: Decimal;
  gananciaMes: Decimal;
}

export async function tablero(ahora: Date = new Date()): Promise<Tablero> {
  const hoy = hoyAR(ahora);
  const primeroMes = `${hoy.slice(0, 8)}01`;
  const finMesPasado = sumarDias(primeroMes, -1);
  const primeroMesPasado = `${finMesPasado.slice(0, 8)}01`;
  const dia = Number(hoy.slice(8, 10));
  const ultimoDiaMesPasado = Number(finMesPasado.slice(8, 10));
  const mismoDiaMesPasado = `${finMesPasado.slice(0, 8)}${String(Math.min(dia, ultimoDiaMesPasado)).padStart(2, "0")}`;
  const [t_hoy, mes, anterior] = await Promise.all([
    totalesVentas(hoy, hoy),
    totalesVentas(primeroMes, hoy),
    totalesVentas(primeroMesPasado, mismoDiaMesPasado),
  ]);
  return {
    hoy: t_hoy,
    mes,
    mesAnteriorParejo: anterior,
    variacionPct: anterior.neto.isZero() ? null : mes.neto.minus(anterior.neto).div(anterior.neto).mul(100).toDecimalPlaces(1).toString(),
    ticketPromedioMes: mes.cantidad ? mes.neto.div(mes.cantidad).toDecimalPlaces(2) : D(0),
    gananciaMes: mes.neto.minus(mes.costo).minus(mes.comision),
  };
}

/* -------------------------------------------------------------------------- */
/*  Reportes                                                                   */
/* -------------------------------------------------------------------------- */

const NOTA_DEVOLUCIONES = "Las devoluciones se descuentan de la venta original, aunque se hayan hecho otro día. No cuenta lo anulado.";

const ventasPeriodo: DefinicionReporte = {
  clave: "ventas-periodo",
  titulo: "Ventas por día",
  descripcion: "Cuánto se vendió cada día, con la cantidad de ventas y el ticket promedio.",
  grupo: "Ventas",
  conFechas: true,
  soloGestion: true,
  async ejecutar({ desde, hasta }) {
    const filas = await db.$queryRaw<{ dia: Date; cantidad: bigint; bruto: unknown; dev: unknown; neto: unknown }[]>`
      WITH ${ventasNetas(desde, hasta)}
      SELECT ${DIA_AR} AS dia, COUNT(*) AS cantidad, SUM(bruto) AS bruto, SUM(dev) AS dev, SUM(neto) AS neto
        FROM vn GROUP BY 1 ORDER BY 1`;
    const t = await totalesVentas(desde, hasta);
    return {
      columnas: [
        { clave: "fecha", titulo: "Día", tipo: "fecha" },
        { clave: "cantidad", titulo: "Ventas", tipo: "numero", totalizar: true },
        { clave: "bruto", titulo: "Vendido", tipo: "dinero", totalizar: true },
        { clave: "devoluciones", titulo: "Devoluciones", tipo: "dinero", totalizar: true },
        { clave: "neto", titulo: "Total neto", tipo: "dinero", totalizar: true },
        { clave: "ticket", titulo: "Ticket promedio", tipo: "dinero" },
      ],
      filas: filas.map((f) => ({
        fecha: f.dia.toISOString().slice(0, 10),
        cantidad: String(f.cantidad),
        bruto: num(f.bruto),
        devoluciones: num(f.dev),
        neto: num(f.neto),
        ticket: Number(f.cantidad) ? D(f.neto as never).div(Number(f.cantidad)).toDecimalPlaces(2).toString() : "0",
      })),
      resumen: [
        { etiqueta: "Ventas netas", valor: t.neto.toString(), tipo: "dinero" },
        { etiqueta: "Cantidad de ventas", valor: String(t.cantidad), tipo: "numero" },
        { etiqueta: "Ticket promedio", valor: t.cantidad ? t.neto.div(t.cantidad).toDecimalPlaces(2).toString() : "0", tipo: "dinero" },
      ],
      nota: NOTA_DEVOLUCIONES,
    };
  },
};

const ventasVendedor: DefinicionReporte = {
  clave: "ventas-vendedor",
  titulo: "Ventas por vendedor",
  descripcion: "Cuánto vendió cada persona del equipo.",
  grupo: "Ventas",
  conFechas: true,
  soloGestion: true,
  async ejecutar({ desde, hasta }) {
    const filas = await db.$queryRaw<{ nombre: string; cantidad: bigint; neto: unknown }[]>`
      WITH ${ventasNetas(desde, hasta)}
      SELECT u.nombre, COUNT(*) AS cantidad, SUM(vn.neto) AS neto
        FROM vn JOIN usuarios u ON u.id = vn."usuarioId" GROUP BY u.id, u.nombre ORDER BY SUM(vn.neto) DESC`;
    return {
      columnas: [
        { clave: "vendedor", titulo: "Vendedor", tipo: "texto" },
        { clave: "cantidad", titulo: "Ventas", tipo: "numero", totalizar: true },
        { clave: "neto", titulo: "Total neto", tipo: "dinero", totalizar: true },
        { clave: "ticket", titulo: "Ticket promedio", tipo: "dinero" },
      ],
      filas: filas.map((f) => ({ vendedor: f.nombre, cantidad: String(f.cantidad), neto: num(f.neto), ticket: Number(f.cantidad) ? D(f.neto as never).div(Number(f.cantidad)).toDecimalPlaces(2).toString() : "0" })),
      resumen: [],
      nota: NOTA_DEVOLUCIONES,
    };
  },
};

const ventasMedio: DefinicionReporte = {
  clave: "ventas-medio",
  titulo: "Ventas por medio de pago",
  descripcion: "Cuánto se cobró en efectivo, transferencia, tarjeta, Mercado Pago o a cuenta, y cuánto se llevaron de comisión.",
  grupo: "Ventas",
  conFechas: true,
  soloGestion: true,
  async ejecutar({ desde, hasta }) {
    const r = rangoDiaAR(desde, hasta);
    const cobrado = await db.$queryRaw<{ id: number; nombre: string; cantidad: bigint; monto: unknown; comision: unknown }[]>`
      SELECT m.id, m.nombre, COUNT(*) AS cantidad, SUM(p.monto) AS monto, SUM(p.comision) AS comision
        FROM ventas_pagos p JOIN ventas v ON v.id = p."ventaId" JOIN medios_pago m ON m.id = p."medioPagoId"
       WHERE v.estado = 'CONFIRMADA' AND v."creadoEn" >= ${r.desde} AND v."creadoEn" < ${r.hasta}
       GROUP BY m.id, m.nombre`;
    const devuelto = await db.$queryRaw<{ id: number; total: unknown }[]>`
      SELECT d."medioPagoId" AS id, SUM(d.total) AS total
        FROM devoluciones d JOIN ventas v ON v.id = d."ventaId"
       WHERE v.estado = 'CONFIRMADA' AND v."creadoEn" >= ${r.desde} AND v."creadoEn" < ${r.hasta}
       GROUP BY d."medioPagoId"`;
    const ids = new Set([...cobrado.map((c) => c.id), ...devuelto.map((d) => d.id)]);
    const medios = await db.medioPago.findMany({ where: { id: { in: [...ids] } }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] });
    const filas: Fila[] = medios.map((m) => {
      const c = cobrado.find((x) => x.id === m.id);
      const d = devuelto.find((x) => x.id === m.id);
      const monto = D(c?.monto as never);
      const dev = D(d?.total as never);
      return { medio: m.nombre, cantidad: String(c?.cantidad ?? 0), cobrado: monto.toString(), devuelto: dev.toString(), neto: monto.minus(dev).toString(), comision: num(c?.comision) };
    });
    return {
      columnas: [
        { clave: "medio", titulo: "Medio de pago", tipo: "texto" },
        { clave: "cantidad", titulo: "Pagos", tipo: "numero", totalizar: true },
        { clave: "cobrado", titulo: "Cobrado", tipo: "dinero", totalizar: true },
        { clave: "devuelto", titulo: "Devuelto", tipo: "dinero", totalizar: true },
        { clave: "neto", titulo: "Neto", tipo: "dinero", totalizar: true },
        { clave: "comision", titulo: "Comisión del medio", tipo: "dinero", totalizar: true },
      ],
      filas,
      resumen: [],
      nota: "La cuenta corriente aparece como un medio más: es plata que todavía no se cobró. " + NOTA_DEVOLUCIONES,
    };
  },
};

const ventasCategoria: DefinicionReporte = {
  clave: "ventas-categoria",
  titulo: "Ventas por categoría",
  descripcion: "Qué rubros venden más.",
  grupo: "Ventas",
  conFechas: true,
  soloGestion: true,
  async ejecutar({ desde, hasta }) {
    const r = rangoDiaAR(desde, hasta);
    const filas = await db.$queryRaw<{ categoria: string | null; unidades: unknown; importe: unknown }[]>`
      SELECT c.nombre AS categoria, SUM(i.cantidad - i."cantidadDevuelta") AS unidades, SUM(i.neto - i."montoDevuelto") AS importe
        FROM ventas_items i JOIN ventas v ON v.id = i."ventaId" JOIN productos p ON p.id = i."productoId" LEFT JOIN categorias c ON c.id = p."categoriaId"
       WHERE v.estado = 'CONFIRMADA' AND v."creadoEn" >= ${r.desde} AND v."creadoEn" < ${r.hasta}
       GROUP BY c.nombre ORDER BY SUM(i.neto - i."montoDevuelto") DESC`;
    const total = filas.reduce((a, f) => a.plus(D(f.importe as never)), D(0));
    return {
      columnas: [
        { clave: "categoria", titulo: "Categoría", tipo: "texto" },
        { clave: "unidades", titulo: "Unidades", tipo: "cantidad", totalizar: true },
        { clave: "importe", titulo: "Vendido", tipo: "dinero", totalizar: true },
        { clave: "participacion", titulo: "% del total", tipo: "porcentaje" },
      ],
      filas: filas.map((f) => ({ categoria: f.categoria ?? "Sin categoría", unidades: num(f.unidades), importe: num(f.importe), participacion: pct(D(f.importe as never), total) })),
      resumen: [],
      nota: "Se calcula por línea de venta: puede diferir unos pesos del total por redondeos y recargos.",
    };
  },
};

function productosVendidos(orden: "mas" | "menos"): DefinicionReporte {
  return {
    clave: orden === "mas" ? "productos-mas-vendidos" : "productos-menos-vendidos",
    titulo: orden === "mas" ? "Productos más vendidos" : "Productos menos vendidos",
    descripcion: orden === "mas" ? "Los 50 productos que más salieron en el período." : "Los productos que menos salieron (incluye los que no se vendieron nada).",
    grupo: "Ventas",
    conFechas: true,
    soloGestion: true,
    async ejecutar({ desde, hasta }) {
      const r = rangoDiaAR(desde, hasta);
      const filas = await db.$queryRaw<{ codigo: string; nombre: string; unidades: unknown; importe: unknown; stock: unknown }[]>`
        SELECT p.codigo, p.nombre, COALESCE(SUM(i.cantidad - i."cantidadDevuelta"), 0) AS unidades, COALESCE(SUM(i.neto - i."montoDevuelto"), 0) AS importe, p."stockActual" AS stock
          FROM productos p
          LEFT JOIN (SELECT i.* FROM ventas_items i JOIN ventas v ON v.id = i."ventaId"
                      WHERE v.estado = 'CONFIRMADA' AND v."creadoEn" >= ${r.desde} AND v."creadoEn" < ${r.hasta}) i ON i."productoId" = p.id
         WHERE p.activo = true
         GROUP BY p.id
        ${orden === "mas" ? Prisma.sql`HAVING SUM(i.cantidad - i."cantidadDevuelta") > 0 ORDER BY unidades DESC, p.nombre LIMIT 50` : Prisma.sql`ORDER BY unidades ASC, p."stockActual" DESC, p.nombre LIMIT 100`}`;
      return {
        columnas: [
          { clave: "codigo", titulo: "Código", tipo: "texto" },
          { clave: "producto", titulo: "Producto", tipo: "texto" },
          { clave: "unidades", titulo: "Unidades vendidas", tipo: "cantidad", totalizar: true },
          { clave: "importe", titulo: "Vendido", tipo: "dinero", totalizar: true },
          { clave: "stock", titulo: "Stock actual", tipo: "cantidad" },
        ],
        filas: filas.map((f) => ({ codigo: f.codigo, producto: f.nombre, unidades: num(f.unidades), importe: num(f.importe), stock: num(f.stock) })),
        resumen: [],
      };
    },
  };
}

const ganancia: DefinicionReporte = {
  clave: "ganancia",
  titulo: "Ganancia por día",
  descripcion: "Ventas menos costo de la mercadería y comisiones de los medios de pago. Abajo, el resultado después de los gastos.",
  grupo: "Ganancia",
  conFechas: true,
  soloGestion: true,
  async ejecutar({ desde, hasta }) {
    const filas = await db.$queryRaw<{ dia: Date; neto: unknown; costo: unknown; comision: unknown }[]>`
      WITH ${ventasNetas(desde, hasta)}
      SELECT ${DIA_AR} AS dia, SUM(neto) AS neto, SUM(costo) AS costo, SUM(comision) AS comision FROM vn GROUP BY 1 ORDER BY 1`;
    const t = await totalesVentas(desde, hasta);
    const gastos = await totalGastos(desde, hasta);
    const bruta = t.neto.minus(t.costo).minus(t.comision);
    return {
      columnas: [
        { clave: "fecha", titulo: "Día", tipo: "fecha" },
        { clave: "neto", titulo: "Ventas netas", tipo: "dinero", totalizar: true },
        { clave: "costo", titulo: "Costo", tipo: "dinero", totalizar: true },
        { clave: "comision", titulo: "Comisiones", tipo: "dinero", totalizar: true },
        { clave: "ganancia", titulo: "Ganancia", tipo: "dinero", totalizar: true },
        { clave: "margen", titulo: "Margen", tipo: "porcentaje" },
      ],
      filas: filas.map((f) => {
        const neto = D(f.neto as never);
        const g = neto.minus(D(f.costo as never)).minus(D(f.comision as never));
        return { fecha: f.dia.toISOString().slice(0, 10), neto: neto.toString(), costo: num(f.costo), comision: num(f.comision), ganancia: g.toString(), margen: pct(g, neto) };
      }),
      resumen: [
        { etiqueta: "Ventas netas", valor: t.neto.toString(), tipo: "dinero" },
        { etiqueta: "Costo de lo vendido", valor: t.costo.toString(), tipo: "dinero" },
        { etiqueta: "Comisiones de medios de pago", valor: t.comision.toString(), tipo: "dinero" },
        { etiqueta: "Ganancia bruta", valor: bruta.toString(), tipo: "dinero" },
        { etiqueta: "Gastos del período", valor: gastos.toString(), tipo: "dinero" },
        { etiqueta: "Resultado después de gastos", valor: sinCero(bruta.minus(gastos)).toString(), tipo: "dinero" },
      ],
      nota: "Ganancia = ventas netas − costo guardado al momento de vender − comisión del medio de pago. Los costos se toman con IVA incluido, igual que los precios. " + NOTA_DEVOLUCIONES,
    };
  },
};

const gananciaProductos: DefinicionReporte = {
  clave: "ganancia-productos",
  titulo: "Ganancia por producto",
  descripcion: "Qué productos dejan más ganancia (sin descontar la comisión de los medios de pago).",
  grupo: "Ganancia",
  conFechas: true,
  soloGestion: true,
  async ejecutar({ desde, hasta }) {
    const r = rangoDiaAR(desde, hasta);
    const filas = await db.$queryRaw<{ codigo: string; nombre: string; unidades: unknown; ventas: unknown; costo: unknown }[]>`
      SELECT p.codigo, p.nombre, SUM(i.cantidad - i."cantidadDevuelta") AS unidades, SUM(i.neto - i."montoDevuelto") AS ventas,
             SUM((i.cantidad - i."cantidadDevuelta") * i."costoUnitario") AS costo
        FROM ventas_items i JOIN ventas v ON v.id = i."ventaId" JOIN productos p ON p.id = i."productoId"
       WHERE v.estado = 'CONFIRMADA' AND v."creadoEn" >= ${r.desde} AND v."creadoEn" < ${r.hasta}
       GROUP BY p.id HAVING SUM(i.cantidad - i."cantidadDevuelta") > 0
       ORDER BY SUM(i.neto - i."montoDevuelto") - SUM((i.cantidad - i."cantidadDevuelta") * i."costoUnitario") DESC`;
    return {
      columnas: [
        { clave: "codigo", titulo: "Código", tipo: "texto" },
        { clave: "producto", titulo: "Producto", tipo: "texto" },
        { clave: "unidades", titulo: "Unidades", tipo: "cantidad", totalizar: true },
        { clave: "ventas", titulo: "Vendido", tipo: "dinero", totalizar: true },
        { clave: "costo", titulo: "Costo", tipo: "dinero", totalizar: true },
        { clave: "ganancia", titulo: "Ganancia", tipo: "dinero", totalizar: true },
        { clave: "margen", titulo: "Margen", tipo: "porcentaje" },
      ],
      filas: filas.map((f) => {
        const v = D(f.ventas as never);
        const g = v.minus(D(f.costo as never));
        return { codigo: f.codigo, producto: f.nombre, unidades: num(f.unidades), ventas: v.toString(), costo: num(f.costo), ganancia: g.toString(), margen: pct(g, v) };
      }),
      resumen: [],
      nota: "Se calcula por línea de venta, así que no incluye recargos ni redondeos ni la comisión de los medios de pago.",
    };
  },
};

const stockValor: DefinicionReporte = {
  clave: "stock-valor",
  titulo: "Valor del stock",
  descripcion: "Cuánta plata hay en mercadería: a lo que costó y a lo que se vendería.",
  grupo: "Stock",
  conFechas: false,
  soloGestion: true,
  async ejecutar() {
    const filas = await db.$queryRaw<{ codigo: string; nombre: string; stock: unknown; costo: unknown; precio: unknown }[]>`
      SELECT p.codigo, p.nombre, p."stockActual" AS stock, p.costo, pp.precio
        FROM productos p
        LEFT JOIN listas_precios l ON l."esGeneral" = true
        LEFT JOIN precios_producto pp ON pp."productoId" = p.id AND pp."listaId" = l.id
       WHERE p.activo = true AND p."stockActual" > 0
       ORDER BY p."stockActual" * p.costo DESC, p.nombre`;
    const rows = filas.map((f) => {
      const stock = D(f.stock as never);
      return { codigo: f.codigo, producto: f.nombre, stock: stock.toString(), costo: num(f.costo), precio: f.precio === null ? null : num(f.precio), valorCosto: stock.mul(D(f.costo as never)).toDecimalPlaces(2).toString(), valorPrecio: f.precio === null ? "0" : stock.mul(D(f.precio as never)).toDecimalPlaces(2).toString() };
    });
    const aCosto = rows.reduce((a, f) => a.plus(D(f.valorCosto)), D(0));
    const aPrecio = rows.reduce((a, f) => a.plus(D(f.valorPrecio)), D(0));
    return {
      columnas: [
        { clave: "codigo", titulo: "Código", tipo: "texto" },
        { clave: "producto", titulo: "Producto", tipo: "texto" },
        { clave: "stock", titulo: "Stock", tipo: "cantidad" },
        { clave: "costo", titulo: "Costo", tipo: "dinero" },
        { clave: "precio", titulo: "Precio", tipo: "dinero" },
        { clave: "valorCosto", titulo: "Valor a costo", tipo: "dinero", totalizar: true },
        { clave: "valorPrecio", titulo: "Valor a precio", tipo: "dinero", totalizar: true },
      ],
      filas: rows,
      resumen: [
        { etiqueta: "Stock a costo", valor: aCosto.toString(), tipo: "dinero" },
        { etiqueta: "Stock a precio de venta", valor: aPrecio.toString(), tipo: "dinero" },
        { etiqueta: "Ganancia potencial", valor: aPrecio.minus(aCosto).toString(), tipo: "dinero" },
      ],
      nota: "Es una foto de hoy. Solo cuenta productos activos con stock. El precio es el de la lista general.",
    };
  },
};

const stockBajo: DefinicionReporte = {
  clave: "stock-bajo",
  titulo: "Productos con poco stock",
  descripcion: "Los que están por debajo del stock mínimo: lo que hay que reponer.",
  grupo: "Stock",
  conFechas: false,
  soloGestion: true,
  async ejecutar() {
    const filas = await db.$queryRaw<{ codigo: string; nombre: string; stock: unknown; minimo: unknown; proveedor: string | null }[]>`
      SELECT p.codigo, p.nombre, p."stockActual" AS stock, p."stockMinimo" AS minimo, pr."razonSocial" AS proveedor
        FROM productos p LEFT JOIN proveedores pr ON pr.id = p."proveedorId"
       WHERE p.activo = true AND p."stockActual" < p."stockMinimo"
       ORDER BY (p."stockMinimo" - p."stockActual") DESC, p.nombre`;
    return {
      columnas: [
        { clave: "codigo", titulo: "Código", tipo: "texto" },
        { clave: "producto", titulo: "Producto", tipo: "texto" },
        { clave: "stock", titulo: "Stock", tipo: "cantidad" },
        { clave: "minimo", titulo: "Mínimo", tipo: "cantidad" },
        { clave: "faltan", titulo: "Faltan", tipo: "cantidad" },
        { clave: "proveedor", titulo: "Proveedor", tipo: "texto" },
      ],
      filas: filas.map((f) => ({ codigo: f.codigo, producto: f.nombre, stock: num(f.stock), minimo: num(f.minimo), faltan: D(f.minimo as never).minus(D(f.stock as never)).toString(), proveedor: f.proveedor ?? "" })),
      resumen: [],
    };
  },
};

const saldosClientes: DefinicionReporte = {
  clave: "saldos-clientes",
  titulo: "Lo que nos deben los clientes",
  descripcion: "Saldo de cuenta corriente de cada cliente que debe, con la fecha de la deuda más vieja.",
  grupo: "Cuentas",
  conFechas: false,
  soloGestion: true,
  async ejecutar() {
    const l = (await listarDeudores()).sort((a, b) => b.saldo.comparedTo(a.saldo));
    return {
      columnas: [
        { clave: "cliente", titulo: "Cliente", tipo: "texto" },
        { clave: "telefono", titulo: "Teléfono", tipo: "texto" },
        { clave: "desde", titulo: "Debe desde", tipo: "fecha" },
        { clave: "saldo", titulo: "Saldo", tipo: "dinero", totalizar: true },
      ],
      filas: l.map((c) => ({ cliente: c.nombre, telefono: c.telefono ?? "", desde: c.desde ? c.desde.toISOString().slice(0, 10) : null, saldo: c.saldo.toString() })),
      resumen: [],
      nota: "Es una foto de hoy.",
    };
  },
};

const saldosProveedores: DefinicionReporte = {
  clave: "saldos-proveedores",
  titulo: "Lo que debemos a proveedores",
  descripcion: "Saldo de la cuenta corriente con cada proveedor.",
  grupo: "Cuentas",
  conFechas: false,
  soloGestion: true,
  async ejecutar() {
    const l = await db.proveedor.findMany({ where: { saldo: { gt: 0 } }, orderBy: { saldo: "desc" } });
    return {
      columnas: [
        { clave: "proveedor", titulo: "Proveedor", tipo: "texto" },
        { clave: "telefono", titulo: "Teléfono", tipo: "texto" },
        { clave: "saldo", titulo: "Saldo", tipo: "dinero", totalizar: true },
      ],
      filas: l.map((p) => ({ proveedor: p.razonSocial, telefono: p.telefono ?? "", saldo: p.saldo.toString() })),
      resumen: [],
      nota: "Es una foto de hoy.",
    };
  },
};

const cajaCategorias: DefinicionReporte = {
  clave: "caja-movimientos",
  titulo: "Ingresos y egresos de caja",
  descripcion: "Todo lo que entró y salió de las cajas, agrupado por tipo de movimiento y categoría.",
  grupo: "Caja y gastos",
  conFechas: true,
  soloGestion: true,
  async ejecutar({ desde, hasta }) {
    const r = rangoDiaAR(desde, hasta);
    const filas = await db.$queryRaw<{ origen: string; categoria: string | null; ingresos: unknown; egresos: unknown }[]>`
      SELECT m.origen::text AS origen, m.categoria,
             COALESCE(SUM(m.monto) FILTER (WHERE m.tipo = 'INGRESO'), 0) AS ingresos,
             COALESCE(SUM(m.monto) FILTER (WHERE m.tipo = 'EGRESO'), 0) AS egresos
        FROM movimientos_caja m
       WHERE m."creadoEn" >= ${r.desde} AND m."creadoEn" < ${r.hasta}
       GROUP BY m.origen, m.categoria ORDER BY m.origen, m.categoria`;
    const rows = filas.map((f) => ({ origen: ETIQUETA_ORIGEN_CAJA[f.origen] ?? f.origen, categoria: f.categoria ?? "", ingresos: num(f.ingresos), egresos: num(f.egresos) }));
    const ing = rows.reduce((a, f) => a.plus(D(f.ingresos)), D(0));
    const egr = rows.reduce((a, f) => a.plus(D(f.egresos)), D(0));
    return {
      columnas: [
        { clave: "origen", titulo: "Movimiento", tipo: "texto" },
        { clave: "categoria", titulo: "Categoría", tipo: "texto" },
        { clave: "ingresos", titulo: "Ingresos", tipo: "dinero", totalizar: true },
        { clave: "egresos", titulo: "Egresos", tipo: "dinero", totalizar: true },
      ],
      filas: rows,
      resumen: [{ etiqueta: "Entró − salió", valor: ing.minus(egr).toString(), tipo: "dinero" }],
      nota: "Incluye todos los medios de pago (efectivo, transferencias, tarjeta). Las ventas a cuenta corriente no mueven la caja.",
    };
  },
};

const gastosCategoria: DefinicionReporte = {
  clave: "gastos",
  titulo: "Gastos por categoría",
  descripcion: "Alquiler, servicios, sueldos, impuestos y otros gastos del negocio.",
  grupo: "Caja y gastos",
  conFechas: true,
  soloGestion: true,
  async ejecutar({ desde, hasta }) {
    const g = await db.gasto.groupBy({ by: ["categoria"], where: { anuladoEn: null, fecha: { gte: new Date(`${desde}T00:00:00Z`), lte: new Date(`${hasta}T00:00:00Z`) } }, _sum: { monto: true }, _count: true });
    const filas = g.map((x) => ({ categoria: ETIQUETA_CATEGORIA_GASTO[x.categoria], cantidad: String(x._count), monto: num(x._sum.monto) })).sort((a, b) => D(b.monto).comparedTo(D(a.monto)));
    return {
      columnas: [
        { clave: "categoria", titulo: "Categoría", tipo: "texto" },
        { clave: "cantidad", titulo: "Gastos", tipo: "numero", totalizar: true },
        { clave: "monto", titulo: "Monto", tipo: "dinero", totalizar: true },
      ],
      filas,
      resumen: [],
      nota: "No incluye gastos anulados.",
    };
  },
};

/** Lo único que ve un vendedor: sus propias ventas de hoy, sin costos ni ganancias. */
const misVentas: DefinicionReporte = {
  clave: "mis-ventas",
  titulo: "Mis ventas de hoy",
  descripcion: "Las ventas que hiciste hoy.",
  grupo: "Ventas",
  conFechas: false,
  soloGestion: false,
  async ejecutar({ usuario }) {
    const hoy = hoyAR();
    const filas = await db.$queryRaw<{ numero: number; creadoEn: Date; cliente: string | null; bruto: unknown; dev: unknown; neto: unknown }[]>`
      WITH ${ventasNetas(hoy, hoy, usuario.id)}
      SELECT vn.numero, vn."creadoEn", c.nombre AS cliente, vn.bruto, vn.dev, vn.neto
        FROM vn LEFT JOIN clientes c ON c.id = vn."clienteId" ORDER BY vn."creadoEn"`;
    const total = filas.reduce((a, f) => a.plus(D(f.neto as never)), D(0));
    return {
      columnas: [
        { clave: "numero", titulo: "N°", tipo: "texto" },
        { clave: "hora", titulo: "Hora", tipo: "texto" },
        { clave: "cliente", titulo: "Cliente", tipo: "texto" },
        { clave: "neto", titulo: "Total", tipo: "dinero", totalizar: true },
      ],
      filas: filas.map((f) => ({
        numero: String(f.numero).padStart(8, "0"),
        hora: new Intl.DateTimeFormat("es-AR", { timeZone: ZONA_HORARIA, hour: "2-digit", minute: "2-digit", hour12: false }).format(f.creadoEn),
        cliente: f.cliente ?? "",
        neto: num(f.neto),
      })),
      resumen: [
        { etiqueta: "Vendiste hoy", valor: total.toString(), tipo: "dinero" },
        { etiqueta: "Cantidad de ventas", valor: String(filas.length), tipo: "numero" },
      ],
    };
  },
};

export const REPORTES: DefinicionReporte[] = [
  misVentas,
  ventasPeriodo,
  ventasVendedor,
  ventasMedio,
  ventasCategoria,
  productosVendidos("mas"),
  productosVendidos("menos"),
  ganancia,
  gananciaProductos,
  stockValor,
  stockBajo,
  saldosClientes,
  saldosProveedores,
  cajaCategorias,
  gastosCategoria,
];

export function reportePermitido(r: DefinicionReporte, rol: Rol): boolean {
  if (rol === "VENDEDOR") return !r.soloGestion;
  if (r.clave === "mis-ventas") return false; // la gestión usa los reportes completos
  return puede(rol, "verCostos");
}

export function reportesDisponibles(rol: Rol): DefinicionReporte[] {
  return REPORTES.filter((r) => reportePermitido(r, rol));
}

export function buscarReporte(clave: string): DefinicionReporte | undefined {
  return REPORTES.find((r) => r.clave === clave);
}

export const GRUPOS_REPORTE: DefinicionReporte["grupo"][] = ["Ventas", "Ganancia", "Stock", "Cuentas", "Caja y gastos"];
