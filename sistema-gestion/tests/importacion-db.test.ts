import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { aplicarImportacion, vistaPreviaImportacion } from "@/lib/importacion-db";
import { reiniciarBase } from "./helpers";

let adminId: number;
beforeEach(async () => {
  adminId = (await reiniciarBase()).admin.id;
  await db.listaPrecio.updateMany({ where: { esGeneral: true }, data: { tipo: "MARGEN", margen: 40 } });
  await db.listaPrecio.create({ data: { nombre: "Mayorista", tipo: "MARGEN", margen: 25 } });
});

const csv = (filas: string[][]) => Buffer.from(filas.map((f) => f.join(";")).join("\n"), "utf8");

async function invariantes() {
  const productos = await db.producto.findMany();
  for (const p of productos) {
    const s = await db.movimientoStock.aggregate({ where: { productoId: p.id }, _sum: { cantidad: true } });
    expect(p.stockActual.toString(), `stock de ${p.codigo}`).toBe((s._sum.cantidad ?? 0).toString());
  }
}

describe("importación de productos", () => {
  it("importa 500 productos con categorías, marcas, proveedores, barras, precios y stock", async () => {
    const filas = [["codigo", "nombre", "codigos_barras", "categoria", "marca", "proveedor", "costo", "precio", "stock", "stock_minimo"]];
    for (let i = 1; i <= 500; i++) {
      filas.push([`P${i}`, `Producto ${i}`, `779${String(i).padStart(10, "0")}`, `Cat ${i % 7}`, `Marca ${i % 5}`, `Prov ${i % 3}`, `${1000 + i},50`, i % 10 === 0 ? "9.999,99" : "", String(i % 20), "3"]);
    }
    const buffer = csv(filas);

    const vista = await vistaPreviaImportacion(buffer, "productos.csv");
    expect(vista).toMatchObject({ nuevos: 500, actualizados: 0 });
    expect(vista.categoriasNuevas).toHaveLength(7);
    expect(vista.errores).toEqual([]);
    expect(await db.producto.count()).toBe(0); // la vista previa no escribe nada

    const t0 = Date.now();
    const r = await aplicarImportacion(buffer, "productos.csv", { actualizarStock: false }, adminId);
    console.log(`Importación de 500 productos: ${Date.now() - t0} ms`);
    expect(r).toEqual({ creados: 500, actualizados: 0, omitidosPorError: 0 });
    expect(await db.producto.count()).toBe(500);
    expect(await db.categoria.count()).toBe(7);
    expect(await db.proveedor.count()).toBe(3);
    expect(await db.codigoBarra.count()).toBe(500);
    // 2 listas de margen (general 40 % y mayorista 25 %) x 500 productos
    expect(await db.precioProducto.count()).toBe(1000);

    const general = await db.listaPrecio.findFirstOrThrow({ where: { esGeneral: true } });
    const p1 = await db.producto.findUniqueOrThrow({ where: { codigo: "P1" }, include: { precios: true } });
    expect(p1.costo.toString()).toBe("1001.5");
    expect(p1.precios.find((x) => x.listaId === general.id)?.precio.toString()).toBe("1402.1"); // 1001,50 * 1,40
    const p10 = await db.producto.findUniqueOrThrow({ where: { codigo: "P10" }, include: { precios: true } });
    expect(p10.precios.find((x) => x.listaId === general.id)).toMatchObject({ fijo: true });
    expect(p10.precios.find((x) => x.listaId === general.id)?.precio.toString()).toBe("9999.99");
    await invariantes();
  });

  it("al reimportar actualiza por código, recalcula precios automáticos y respeta los fijos", async () => {
    await aplicarImportacion(csv([["codigo", "nombre", "costo", "precio", "stock"], ["A", "Auto", "1000", "", "10"], ["B", "Fijo", "1000", "5000", "10"]]), "a.csv", { actualizarStock: false }, adminId);
    const r = await aplicarImportacion(csv([["codigo", "nombre", "costo", "stock"], ["A", "Auto", "2000", "99"], ["B", "Fijo", "2000", "99"]]), "b.csv", { actualizarStock: false }, adminId);
    expect(r).toMatchObject({ creados: 0, actualizados: 2 });
    const general = await db.listaPrecio.findFirstOrThrow({ where: { esGeneral: true } });
    const precio = async (codigo: string) => (await db.precioProducto.findFirstOrThrow({ where: { listaId: general.id, producto: { codigo } } })).precio.toString();
    expect(await precio("A")).toBe("2800");
    expect(await precio("B")).toBe("5000");
    // sin "reemplazar stock", el stock del archivo se ignora en productos existentes
    expect((await db.producto.findUniqueOrThrow({ where: { codigo: "A" } })).stockActual.toString()).toBe("10");
    expect(await db.auditoria.count({ where: { accion: "cambio_costo" } })).toBe(2);
  });

  it("con 'reemplazar stock' registra un ajuste por la diferencia", async () => {
    await aplicarImportacion(csv([["codigo", "nombre", "stock"], ["A", "Uno", "10"]]), "a.csv", { actualizarStock: false }, adminId);
    await aplicarImportacion(csv([["codigo", "nombre", "stock"], ["A", "Uno", "4"]]), "b.csv", { actualizarStock: true }, adminId);
    const p = await db.producto.findUniqueOrThrow({ where: { codigo: "A" } });
    expect(p.stockActual.toString()).toBe("4");
    const movs = await db.movimientoStock.findMany({ where: { productoId: p.id }, orderBy: { id: "asc" } });
    expect(movs.map((m) => [m.tipo, m.cantidad.toString(), m.saldo.toString()])).toEqual([["INICIAL", "10", "10"], ["AJUSTE", "-6", "4"]]);
    expect(await db.auditoria.count({ where: { accion: "ajuste_stock" } })).toBe(1);
    await invariantes();
  });

  it("omite las filas con errores y no frena al resto; rechaza códigos de barras de otro producto", async () => {
    await aplicarImportacion(csv([["codigo", "nombre", "codigos_barras"], ["A", "Uno", "111"]]), "a.csv", { actualizarStock: false }, adminId);
    const buffer = csv([["codigo", "nombre", "costo", "codigos_barras"], ["B", "Dos", "100", ""], ["C", "Tres", "xx", ""], ["D", "Cuatro", "100", "111"]]);
    const vista = await vistaPreviaImportacion(buffer, "b.csv");
    expect(vista.nuevos).toBe(1);
    expect(vista.errores.map((e) => e.fila)).toEqual([3, 4]);
    const r = await aplicarImportacion(buffer, "b.csv", { actualizarStock: false }, adminId);
    expect(r).toMatchObject({ creados: 1, omitidosPorError: 2 });
    expect((await db.producto.findMany({ select: { codigo: true }, orderBy: { codigo: "asc" } })).map((p) => p.codigo)).toEqual(["A", "B"]);
  });

  it("genera códigos automáticos para filas sin código", async () => {
    await aplicarImportacion(csv([["nombre"], ["Sin código 1"], ["Sin código 2"]]), "a.csv", { actualizarStock: false }, adminId);
    expect((await db.producto.findMany({ orderBy: { id: "asc" } })).map((p) => p.codigo)).toEqual(["00001", "00002"]);
  });

  it("es todo o nada: si falla a mitad, no queda nada importado", async () => {
    // Un código con más de lo que admite la columna provoca un error de base de datos en la fila 2.
    const buffer = csv([["codigo", "nombre", "costo"], ["OK", "Bueno", "100"], ["X", "Costo gigante", "999999999999999"]]);
    await expect(aplicarImportacion(buffer, "a.csv", { actualizarStock: false }, adminId)).rejects.toThrow();
    expect(await db.producto.count()).toBe(0);
    expect(await db.auditoria.count()).toBe(0);
  });
});
