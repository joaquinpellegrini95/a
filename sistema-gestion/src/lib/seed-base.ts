import type { PrismaClient } from "@prisma/client";

/** Datos de referencia que el sistema necesita para funcionar (idempotente). */
export async function sembrarBase(db: PrismaClient) {
  await db.configuracion.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });

  const general = await db.listaPrecio.findFirst({ where: { esGeneral: true } });
  if (!general) {
    await db.listaPrecio.create({ data: { nombre: "Lista general", tipo: "FIJO", margen: 0, esGeneral: true } });
  }
  const medios = [
    { nombre: "Efectivo", tipo: "EFECTIVO", recargoPorcentaje: 0, orden: 1, activo: true },
    { nombre: "Transferencia", tipo: "TRANSFERENCIA", recargoPorcentaje: 0, orden: 2, activo: true },
    { nombre: "Tarjeta (Posnet)", tipo: "DEBITO", recargoPorcentaje: 0, orden: 3, activo: true },
    { nombre: "Mercado Pago", tipo: "QR", recargoPorcentaje: 0, orden: 4, activo: true },
    { nombre: "Cuenta corriente", tipo: "CUENTA_CORRIENTE", recargoPorcentaje: 0, orden: 5, activo: false }, // Etapa 3
  ] as const;
  for (const m of medios) {
    await db.medioPago.upsert({ where: { nombre: m.nombre }, create: { ...m }, update: {} });
  }
}
