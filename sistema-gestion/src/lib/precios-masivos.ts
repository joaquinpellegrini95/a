import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { D, redondear2, redondearAlMultiplo, type Decimal, type Numerico } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/errores";
import { registrarAuditoria } from "@/lib/auditoria";
import { fijarPrecio, recalcularPreciosDeProducto } from "@/lib/precios";

export interface FiltroAumento {
  categoriaId?: number | null;
  marcaId?: number | null;
  proveedorId?: number | null;
}
export type ObjetivoAumento = "PRECIO" | "COSTO" | "AMBOS";

export interface FilaAumento {
  productoId: number;
  codigo: string;
  nombre: string;
  costoAntes: Decimal;
  costoDespues: Decimal;
  precioAntes: Decimal | null;
  precioDespues: Decimal | null;
}

function ajustar(valor: Decimal, porcentaje: Decimal, multiplo: Numerico): Decimal {
  const nuevo = valor.mul(D(100).plus(porcentaje)).div(100);
  return D(multiplo).gt(0) ? redondearAlMultiplo(nuevo, multiplo) : redondear2(nuevo);
}

/** Calcula (sin guardar) cómo quedarían los productos filtrados. La lista que se toca es la general. */
export async function calcularAumento(args: { filtro: FiltroAumento; porcentaje: Numerico; objetivo: ObjetivoAumento; multiploRedondeo?: Numerico }, tx: Prisma.TransactionClient | typeof db = db): Promise<FilaAumento[]> {
  const porcentaje = D(args.porcentaje);
  if (porcentaje.lte(-100) || porcentaje.gt(1000)) throw new ErrorNegocio("El porcentaje tiene que estar entre −100 y 1000.", { porcentaje: "Fuera de rango." });
  if (porcentaje.isZero()) throw new ErrorNegocio("Ingresá un porcentaje distinto de cero.", { porcentaje: "Ingresá un porcentaje." });
  const general = await tx.listaPrecio.findFirst({ where: { esGeneral: true } });
  const where: Prisma.ProductoWhereInput = { activo: true };
  if (args.filtro.categoriaId) where.categoriaId = args.filtro.categoriaId;
  if (args.filtro.marcaId) where.marcaId = args.filtro.marcaId;
  if (args.filtro.proveedorId) where.proveedorId = args.filtro.proveedorId;
  const productos = await tx.producto.findMany({ where, orderBy: { nombre: "asc" }, include: { precios: { where: { listaId: general?.id ?? -1 } } } });
  const multiplo = args.multiploRedondeo ?? 0;
  return productos.map((p) => {
    const precioActual = p.precios[0]?.precio ?? null;
    const toca = args.objetivo !== "PRECIO";
    const costoDespues = toca ? ajustar(p.costo, porcentaje, 0) : p.costo;
    // Los precios automáticos (por margen) siguen al costo; solo se tocan los precios cargados a mano.
    const tocaPrecio = args.objetivo !== "COSTO" && (general?.tipo === "FIJO" || !!p.precios[0]?.fijo);
    return {
      productoId: p.id,
      codigo: p.codigo,
      nombre: p.nombre,
      costoAntes: p.costo,
      costoDespues,
      precioAntes: precioActual,
      precioDespues: tocaPrecio && precioActual ? ajustar(precioActual, porcentaje, multiplo) : precioActual,
    };
  });
}

/** Aplica el aumento en una sola transacción (todo o nada) y deja auditoría de cada cambio de precio y costo. */
export async function aplicarAumento(args: { filtro: FiltroAumento; porcentaje: Numerico; objetivo: ObjetivoAumento; multiploRedondeo?: Numerico; usuarioId: number }) {
  return db.$transaction(
    async (tx) => {
      const filas = await calcularAumento(args, tx);
      if (filas.length === 0) throw new ErrorNegocio("Ningún producto coincide con el filtro.");
      const general = await tx.listaPrecio.findFirst({ where: { esGeneral: true } });
      let cambiados = 0;
      for (const f of filas) {
        if (!f.costoDespues.equals(f.costoAntes)) {
          await tx.producto.update({ where: { id: f.productoId }, data: { costo: f.costoDespues } });
          await registrarAuditoria({ usuarioId: args.usuarioId, accion: "cambio_costo", entidad: "producto", entidadId: f.productoId, anterior: { costo: f.costoAntes.toFixed(2) }, nuevo: { costo: f.costoDespues.toFixed(2), origen: "aumento_masivo" } }, tx);
          await recalcularPreciosDeProducto(tx, f.productoId, args.usuarioId);
          cambiados++;
        }
        if (general && f.precioDespues && f.precioAntes && !f.precioDespues.equals(f.precioAntes)) {
          await fijarPrecio(tx, { productoId: f.productoId, listaId: general.id, precio: f.precioDespues, fijo: true, usuarioId: args.usuarioId });
          cambiados++;
        }
      }
      await registrarAuditoria({ usuarioId: args.usuarioId, accion: "aumento_masivo", entidad: "producto", nuevo: { porcentaje: D(args.porcentaje).toString(), objetivo: args.objetivo, filtro: args.filtro, productos: filas.length } }, tx);
      return { productos: filas.length, cambios: cambiados };
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}
