import type { Prisma } from "@prisma/client";

/**
 * Número interno correlativo sin saltos (regla 11).
 * Un solo INSERT ... ON CONFLICT DO UPDATE incrementa de forma atómica y bloquea la fila hasta que termina
 * la transacción: dos ventas simultáneas reciben números distintos y, si la venta falla y se revierte,
 * el número también se revierte (no queda un hueco).
 */
export async function siguienteNumero(tx: Prisma.TransactionClient, clave: "venta" | "presupuesto" | "compra"): Promise<number> {
  const r = await tx.$queryRaw<{ ultimo: number }[]>`
    INSERT INTO numeradores (clave, ultimo) VALUES (${clave}, 1)
    ON CONFLICT (clave) DO UPDATE SET ultimo = numeradores.ultimo + 1
    RETURNING ultimo`;
  return r[0].ultimo;
}

export const formatoNumeroInterno = (n: number) => String(n).padStart(8, "0");
