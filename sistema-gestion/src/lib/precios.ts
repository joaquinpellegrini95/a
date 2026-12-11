import type { Prisma } from "@prisma/client";
import { D, precioPorMargen, type Numerico } from "@/lib/dinero";
import { registrarAuditoria } from "@/lib/auditoria";

type Tx = Prisma.TransactionClient;

/**
 * Guarda el precio de un producto en una lista.
 * - `fijo: true`  → precio cargado a mano (no cambia si cambia el costo).
 * - `fijo: false` → se calcula con el margen de la lista (solo listas de tipo MARGEN).
 * Audita los cambios de precio con valor anterior y nuevo.
 */
export async function fijarPrecio(
  tx: Tx,
  args: {
    productoId: number;
    listaId: number;
    precio: Numerico;
    fijo: boolean;
    usuarioId: number | null;
  },
) {
  const nuevo = D(args.precio).toDecimalPlaces(2);
  const previo = await tx.precioProducto.findUnique({
    where: { productoId_listaId: { productoId: args.productoId, listaId: args.listaId } },
  });
  if (previo && previo.precio.equals(nuevo) && previo.fijo === args.fijo) return;
  await tx.precioProducto.upsert({
    where: { productoId_listaId: { productoId: args.productoId, listaId: args.listaId } },
    create: { productoId: args.productoId, listaId: args.listaId, precio: nuevo, fijo: args.fijo },
    update: { precio: nuevo, fijo: args.fijo },
  });
  if (!previo || !previo.precio.equals(nuevo)) {
    await registrarAuditoria(
      {
        usuarioId: args.usuarioId,
        accion: "cambio_precio",
        entidad: "producto",
        entidadId: args.productoId,
        anterior: previo ? { listaId: args.listaId, precio: previo.precio.toFixed(2) } : null,
        nuevo: { listaId: args.listaId, precio: nuevo.toFixed(2) },
      },
      tx,
    );
  }
}

/**
 * Recalcula los precios "automáticos" (no fijos) de un producto en todas las listas de tipo MARGEN.
 * Se llama cuando cambia el costo del producto.
 */
export async function recalcularPreciosDeProducto(tx: Tx, productoId: number, usuarioId: number | null) {
  const producto = await tx.producto.findUniqueOrThrow({ where: { id: productoId } });
  const listas = await tx.listaPrecio.findMany({ where: { tipo: "MARGEN" } });
  for (const lista of listas) {
    const existente = await tx.precioProducto.findUnique({
      where: { productoId_listaId: { productoId, listaId: lista.id } },
    });
    if (existente?.fijo) continue;
    await fijarPrecio(tx, {
      productoId,
      listaId: lista.id,
      precio: precioPorMargen(producto.costo, lista.margen),
      fijo: false,
      usuarioId,
    });
  }
}

/** Recalcula todos los precios automáticos de una lista (cuando cambia su margen). */
export async function recalcularPreciosDeLista(tx: Tx, listaId: number, usuarioId: number | null) {
  const lista = await tx.listaPrecio.findUniqueOrThrow({ where: { id: listaId } });
  if (lista.tipo !== "MARGEN") return;
  const productos = await tx.producto.findMany({ select: { id: true, costo: true } });
  const fijos = await tx.precioProducto.findMany({ where: { listaId, fijo: true }, select: { productoId: true } });
  const fijosSet = new Set(fijos.map((f) => f.productoId));
  for (const p of productos) {
    if (fijosSet.has(p.id)) continue;
    await fijarPrecio(tx, {
      productoId: p.id,
      listaId,
      precio: precioPorMargen(p.costo, lista.margen),
      fijo: false,
      usuarioId,
    });
  }
}
