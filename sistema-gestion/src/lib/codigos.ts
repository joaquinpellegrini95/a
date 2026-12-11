import type { Prisma } from "@prisma/client";

/** Siguiente código interno numérico libre (00001, 00002, ...). */
export async function siguienteCodigoNumerico(tx: Prisma.TransactionClient): Promise<number> {
  const r = await tx.$queryRaw<{ max: number | null }[]>`
    SELECT MAX(codigo::bigint)::int AS max FROM productos WHERE codigo ~ '^[0-9]{1,9}$'`;
  return (r[0]?.max ?? 0) + 1;
}

export const formatearCodigo = (n: number) => String(n).padStart(5, "0");
