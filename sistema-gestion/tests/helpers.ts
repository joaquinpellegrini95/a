import { db } from "@/lib/db";
import { sembrarBase } from "@/lib/seed-base";

/** Vacía la base de pruebas y la deja con los datos de referencia + un administrador. */
export async function reiniciarBase() {
  const tablas = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const lista = tablas.map((t) => `"${t.tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE ${lista} RESTART IDENTITY CASCADE`);
  await sembrarBase(db);
  const admin = await db.usuario.create({ data: { nombre: "Admin Test", usuario: "admin", rol: "ADMINISTRADOR", passwordHash: "x" } });
  return { admin };
}
