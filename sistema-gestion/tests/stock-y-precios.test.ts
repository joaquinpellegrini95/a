import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { moverStock } from "@/lib/stock";
import { fijarPrecio, recalcularPreciosDeLista, recalcularPreciosDeProducto } from "@/lib/precios";
import { reiniciarBase } from "./helpers";

let adminId: number;

beforeEach(async () => {
  adminId = (await reiniciarBase()).admin.id;
  // La configuración inicial del negocio trae una sola lista (fija): estos tests usan listas por margen.
  await db.listaPrecio.updateMany({ where: { esGeneral: true }, data: { tipo: "MARGEN", margen: 40 } });
  await db.listaPrecio.create({ data: { nombre: "Mayorista", tipo: "MARGEN", margen: 25 } });
});

async function crearProducto(codigo: string, costo = 1000) {
  return db.producto.create({ data: { codigo, nombre: `Producto ${codigo}`, costo } });
}

async function invarianteStock(productoId: number) {
  const p = await db.producto.findUniqueOrThrow({ where: { id: productoId } });
  const suma = await db.movimientoStock.aggregate({ where: { productoId }, _sum: { cantidad: true } });
  expect(p.stockActual.toString()).toBe((suma._sum.cantidad ?? 0).toString());
}

describe("movimientos de stock", () => {
  it("guarda el saldo resultante y coincide con la suma de los movimientos", async () => {
    const p = await crearProducto("1");
    await db.$transaction(async (tx) => {
      await moverStock(tx, { productoId: p.id, cantidad: 10, tipo: "INICIAL", usuarioId: adminId });
      await moverStock(tx, { productoId: p.id, cantidad: -3, tipo: "VENTA", usuarioId: adminId, referencia: "venta:1" });
      await moverStock(tx, { productoId: p.id, cantidad: -9, tipo: "VENTA", usuarioId: adminId }); // queda en negativo: permitido por defecto
    });
    const movs = await db.movimientoStock.findMany({ where: { productoId: p.id }, orderBy: { id: "asc" } });
    expect(movs.map((m) => m.saldo.toString())).toEqual(["10", "7", "-2"]);
    await invarianteStock(p.id);
  });

  it("maneja cantidades fraccionarias (kg)", async () => {
    const p = await crearProducto("2");
    await db.$transaction(async (tx) => {
      await moverStock(tx, { productoId: p.id, cantidad: "2.5", tipo: "INICIAL", usuarioId: adminId });
      await moverStock(tx, { productoId: p.id, cantidad: "-0.75", tipo: "VENTA", usuarioId: adminId });
    });
    expect((await db.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe("1.75");
  });

  it("dos personas moviendo el mismo producto a la vez no pierden stock (concurrencia)", async () => {
    const p = await crearProducto("3");
    await db.$transaction((tx) => moverStock(tx, { productoId: p.id, cantidad: 100, tipo: "INICIAL", usuarioId: adminId }));
    await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        db.$transaction((tx) => moverStock(tx, { productoId: p.id, cantidad: -1, tipo: "VENTA", usuarioId: adminId, referencia: `venta:${i}` })),
      ),
    );
    const final = await db.producto.findUniqueOrThrow({ where: { id: p.id } });
    expect(final.stockActual.toString()).toBe("70");
    const saldos = (await db.movimientoStock.findMany({ where: { productoId: p.id, tipo: "VENTA" } })).map((m) => m.saldo.toString());
    expect(new Set(saldos).size).toBe(30); // cada venta vio un saldo distinto
    await invarianteStock(p.id);
  });

  it("si la transacción falla, no queda ni el movimiento ni el cambio de stock", async () => {
    const p = await crearProducto("4");
    await expect(
      db.$transaction(async (tx) => {
        await moverStock(tx, { productoId: p.id, cantidad: 5, tipo: "INICIAL", usuarioId: adminId });
        throw new Error("falla a mitad de camino");
      }),
    ).rejects.toThrow();
    expect((await db.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe("0");
    expect(await db.movimientoStock.count({ where: { productoId: p.id } })).toBe(0);
  });
});

describe("listas de precios", () => {
  it("el precio automático sigue al costo; el precio fijo no", async () => {
    const [general, mayorista] = await Promise.all([
      db.listaPrecio.findFirstOrThrow({ where: { esGeneral: true } }), // margen 40
      db.listaPrecio.findUniqueOrThrow({ where: { nombre: "Mayorista" } }), // margen 25
    ]);
    const p = await crearProducto("10", 1000);
    await db.$transaction(async (tx) => {
      await recalcularPreciosDeProducto(tx, p.id, adminId);
      await fijarPrecio(tx, { productoId: p.id, listaId: mayorista.id, precio: "1111.11", fijo: true, usuarioId: adminId });
    });
    const precio = async (listaId: number) => (await db.precioProducto.findUniqueOrThrow({ where: { productoId_listaId: { productoId: p.id, listaId } } })).precio.toString();
    expect(await precio(general.id)).toBe("1400");
    expect(await precio(mayorista.id)).toBe("1111.11");

    await db.producto.update({ where: { id: p.id }, data: { costo: 2000 } });
    await db.$transaction((tx) => recalcularPreciosDeProducto(tx, p.id, adminId));
    expect(await precio(general.id)).toBe("2800"); // automático: acompaña al costo
    expect(await precio(mayorista.id)).toBe("1111.11"); // fijo: no cambia
  });

  it("cambiar el margen de una lista recalcula solo los precios automáticos", async () => {
    const general = await db.listaPrecio.findFirstOrThrow({ where: { esGeneral: true } });
    const a = await crearProducto("11", 1000);
    const b = await crearProducto("12", 1000);
    await db.$transaction(async (tx) => {
      await recalcularPreciosDeProducto(tx, a.id, adminId);
      await fijarPrecio(tx, { productoId: b.id, listaId: general.id, precio: "1500", fijo: true, usuarioId: adminId });
    });
    await db.listaPrecio.update({ where: { id: general.id }, data: { margen: 50 } });
    await db.$transaction((tx) => recalcularPreciosDeLista(tx, general.id, adminId));
    const get = async (productoId: number) => (await db.precioProducto.findUniqueOrThrow({ where: { productoId_listaId: { productoId, listaId: general.id } } })).precio.toString();
    expect(await get(a.id)).toBe("1500"); // 1000 + 50 %
    expect(await get(b.id)).toBe("1500"); // quedó como lo cargó el usuario
    const todos = await db.auditoria.findMany({ where: { accion: "cambio_precio", entidadId: String(a.id) }, orderBy: { id: "asc" } });
    const cambiosA = todos.filter((c) => (c.valorNuevo as { listaId: number }).listaId === general.id);
    expect(cambiosA).toHaveLength(2); // alta (1400) y cambio (1500) en la lista general
    expect(cambiosA[1].valorAnterior).toMatchObject({ precio: "1400.00" });
    expect(cambiosA[1].valorNuevo).toMatchObject({ precio: "1500.00" });
    expect(cambiosA[1].usuarioId).toBe(adminId);
  });
});
