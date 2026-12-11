import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

type Cliente = Prisma.TransactionClient | typeof db;

/** Guarda quién hizo qué, cuándo, y el valor anterior y nuevo. Pasar `tx` para hacerlo dentro de la transacción. */
export async function registrarAuditoria(
  datos: {
    usuarioId: number | null;
    accion: string;
    entidad: string;
    entidadId?: string | number | null;
    anterior?: unknown;
    nuevo?: unknown;
  },
  cliente: Cliente = db,
) {
  await cliente.auditoria.create({
    data: {
      usuarioId: datos.usuarioId,
      accion: datos.accion,
      entidad: datos.entidad,
      entidadId: datos.entidadId === undefined || datos.entidadId === null ? null : String(datos.entidadId),
      valorAnterior: (datos.anterior ?? undefined) as Prisma.InputJsonValue | undefined,
      valorNuevo: (datos.nuevo ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}
