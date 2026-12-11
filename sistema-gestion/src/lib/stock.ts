import type { Prisma, TipoMovimientoStock } from "@prisma/client";
import { D, type Numerico } from "@/lib/dinero";

type Tx = Prisma.TransactionClient;

/**
 * Único punto de entrada para mover stock. Debe llamarse dentro de una transacción.
 * El UPDATE con incremento lo hace la base de forma atómica, así dos operaciones
 * simultáneas sobre el mismo producto no pisan el saldo del otro (regla de negocio 6).
 * Devuelve el saldo resultante, que queda guardado en el movimiento.
 */
export async function moverStock(
  tx: Tx,
  args: {
    productoId: number;
    cantidad: Numerico; // positivo suma, negativo resta
    tipo: TipoMovimientoStock;
    usuarioId: number;
    motivo?: string | null;
    referencia?: string | null;
  },
) {
  const cantidad = D(args.cantidad).toDecimalPlaces(3);
  const actualizado = await tx.producto.update({
    where: { id: args.productoId },
    data: { stockActual: { increment: cantidad } },
    select: { stockActual: true },
  });
  return tx.movimientoStock.create({
    data: {
      productoId: args.productoId,
      tipo: args.tipo,
      cantidad,
      saldo: actualizado.stockActual,
      motivo: args.motivo ?? null,
      referencia: args.referencia ?? null,
      usuarioId: args.usuarioId,
    },
  });
}
