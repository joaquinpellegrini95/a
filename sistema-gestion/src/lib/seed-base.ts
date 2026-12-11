import type { PrismaClient } from "@prisma/client";

/** Datos de referencia que el sistema necesita para funcionar (idempotente). */
export async function sembrarBase(db: PrismaClient) {
  await db.configuracion.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });

  const general = await db.listaPrecio.findFirst({ where: { esGeneral: true } });
  if (!general) {
    await db.listaPrecio.create({ data: { nombre: "Lista general", tipo: "MARGEN", margen: 40, esGeneral: true } });
  }
  if (!(await db.listaPrecio.findUnique({ where: { nombre: "Mayorista" } }))) {
    await db.listaPrecio.create({ data: { nombre: "Mayorista", tipo: "MARGEN", margen: 25 } });
  }

  const medios = [
    { nombre: "Efectivo", tipo: "EFECTIVO", recargoPorcentaje: 0, orden: 1 },
    { nombre: "Débito", tipo: "DEBITO", recargoPorcentaje: 0, orden: 2 },
    { nombre: "Crédito", tipo: "CREDITO", recargoPorcentaje: 10, orden: 3 },
    { nombre: "Transferencia", tipo: "TRANSFERENCIA", recargoPorcentaje: 0, orden: 4 },
    { nombre: "Mercado Pago / QR", tipo: "QR", recargoPorcentaje: 0, orden: 5 },
    { nombre: "Cuenta corriente", tipo: "CUENTA_CORRIENTE", recargoPorcentaje: 0, orden: 6 },
  ] as const;
  for (const m of medios) {
    await db.medioPago.upsert({ where: { nombre: m.nombre }, create: { ...m }, update: {} });
  }
}
