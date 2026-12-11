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

import { moverStock } from "@/lib/stock";
import type { Rol } from "@prisma/client";

export async function crearUsuario(usuario: string, rol: Rol) {
  return db.usuario.create({ data: { nombre: usuario, usuario, rol, passwordHash: "x" } });
}

/** Producto con precio de venta en la lista general (precio cargado a mano) y stock inicial. */
export async function crearProductoConPrecio(codigo: string, opciones: { costo?: number; precio: number; stock?: number; unidad?: "UNIDAD" | "KG" }, usuarioId: number) {
  const general = await db.listaPrecio.findFirstOrThrow({ where: { esGeneral: true } });
  const p = await db.producto.create({
    data: { codigo, nombre: `Producto ${codigo}`, costo: opciones.costo ?? 0, unidad: opciones.unidad ?? "UNIDAD", precios: { create: { listaId: general.id, precio: opciones.precio, fijo: true } } },
  });
  if (opciones.stock) await db.$transaction((tx) => moverStock(tx, { productoId: p.id, cantidad: opciones.stock!, tipo: "INICIAL", usuarioId }));
  return p;
}

export async function medio(tipo: string) {
  return db.medioPago.findFirstOrThrow({ where: { tipo: tipo as never, activo: true } });
}
