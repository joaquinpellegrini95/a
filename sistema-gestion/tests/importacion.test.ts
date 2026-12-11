import { describe, expect, it } from "vitest";
import { generarCsv, generarXlsx, interpretarMatriz, leerMatriz, normalizarEncabezado, type FilaExportable } from "@/lib/importacion";

describe("interpretarMatriz", () => {
  it("reconoce alias de columnas y formatos argentinos", () => {
    const r = interpretarMatriz(
      [
        ["Código", "Descripción", "EAN", "Rubro", "Precio de costo", "Precio de venta", "Stock", "IVA", "Unidad"],
        ["A1", "Yerba 1 kg", "7790001; 7790002", "Almacén", "1.234,50", "2.000", "10", "10,5", "kg"],
      ],
      [],
    );
    expect(r.errores).toEqual([]);
    const f = r.filas[0];
    expect(f.codigo).toBe("A1");
    expect(f.nombre).toBe("Yerba 1 kg");
    expect(f.barras).toEqual(["7790001", "7790002"]);
    expect(f.categoria).toBe("Almacén");
    expect(f.costo?.toString()).toBe("1234.5");
    expect(f.precio?.toString()).toBe("2000");
    expect(f.iva.toString()).toBe("10.5");
    expect(f.unidad).toBe("KG");
    expect(f.stock?.toString()).toBe("10");
  });

  it("reporta errores por fila y sigue con las demás", () => {
    const r = interpretarMatriz(
      [
        ["codigo", "nombre", "costo", "iva", "unidad"],
        ["1", "Bueno", "100", "21", ""],
        ["2", "", "100", "", ""],
        ["3", "Costo malo", "abc", "", ""],
        ["4", "IVA malo", "100", "15", ""],
        ["5", "Unidad mala", "100", "", "docena"],
        ["1", "Código repetido", "100", "", ""],
      ],
      [],
    );
    expect(r.filas.map((f) => f.codigo)).toEqual(["1"]);
    expect(r.errores.map((e) => e.fila)).toEqual([3, 4, 5, 6, 7]);
  });

  it("detecta códigos de barras repetidos dentro del archivo", () => {
    const r = interpretarMatriz([["nombre", "codigos_barras"], ["A", "111"], ["B", "111"]], []);
    expect(r.filas).toHaveLength(1);
    expect(r.errores[0].mensaje).toMatch(/111/);
  });

  it("exige la columna nombre", () => {
    const r = interpretarMatriz([["codigo", "costo"], ["1", "10"]], []);
    expect(r.filas).toHaveLength(0);
    expect(r.errores[0].mensaje).toMatch(/nombre/);
  });

  it("entiende columnas de otras listas de precios", () => {
    const r = interpretarMatriz([["nombre", "precio", "Precio Mayorista"], ["A", "100", "80"]], ["Mayorista"]);
    expect(r.filas[0].preciosExtra).toEqual([{ lista: "Mayorista", precio: expect.anything() }]);
    expect(r.filas[0].preciosExtra[0].precio.toString()).toBe("80");
  });

  it("avisa de las columnas que no reconoce", () => {
    const r = interpretarMatriz([["nombre", "color"], ["A", "rojo"]], []);
    expect(r.columnasIgnoradas).toEqual(["color"]);
  });

  it("normaliza encabezados", () => {
    expect(normalizarEncabezado(" Código de Barras ")).toBe("codigo_de_barras");
  });
});

describe("archivos", () => {
  const listas = [{ nombre: "Lista general", esGeneral: true }, { nombre: "Mayorista", esGeneral: false }];
  const fila: FilaExportable = {
    codigo: "00012", nombre: "Producto ñandú", barras: "7790001;7790002", categoria: "Almacén", marca: "M", proveedor: "P",
    unidad: "kg", iva: "21", costo: "1234.50", precios: { "Lista general": "2000.00", Mayorista: "1800.00" }, stock: "5.5", stockMinimo: "2",
  };

  it("CSV exportado se vuelve a importar igual (con ; y comas decimales)", async () => {
    const csv = generarCsv([fila], listas, true);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("1234,50");
    const matriz = await leerMatriz(Buffer.from(csv, "utf8"), "x.csv");
    const r = interpretarMatriz(matriz, ["Mayorista"]);
    expect(r.errores).toEqual([]);
    const f = r.filas[0];
    expect(f.codigo).toBe("00012"); // conserva los ceros a la izquierda
    expect(f.costo?.toString()).toBe("1234.5");
    expect(f.stock?.toString()).toBe("5.5");
    expect(f.preciosExtra[0].precio.toString()).toBe("1800");
  });

  it("XLSX exportado se vuelve a importar igual", async () => {
    const buf = await generarXlsx([fila], listas, true);
    const r = interpretarMatriz(await leerMatriz(buf, "x.xlsx"), ["Mayorista"]);
    expect(r.errores).toEqual([]);
    expect(r.filas[0].codigo).toBe("00012");
    expect(r.filas[0].barras).toEqual(["7790001", "7790002"]);
    expect(r.filas[0].precio?.toString()).toBe("2000");
  });

  it("lee CSV guardado en Windows-1252 (Excel en español)", async () => {
    const buf = Buffer.from("nombre;costo\nCañería;10,5\n", "latin1");
    const r = interpretarMatriz(await leerMatriz(buf, "viejo.csv"), []);
    expect(r.filas[0].nombre).toBe("Cañería");
    expect(r.filas[0].costo?.toString()).toBe("10.5");
  });

  it("rechaza formatos no soportados", async () => {
    await expect(leerMatriz(Buffer.from("x"), "a.pdf")).rejects.toThrow(/Formato no soportado/);
  });
});

describe("planilla que se le entrega a la dueña", () => {
  it("se importa sin errores y entiende kilos con decimales, IVA y unidades", async () => {
    const { readFileSync } = await import("node:fs");
    const buf = readFileSync(new URL("./fixtures/planilla-productos-completa.xlsx", import.meta.url));
    const r = interpretarMatriz(await leerMatriz(buf, "planilla.xlsx"), []);
    expect(r.errores).toEqual([]);
    expect(r.columnasIgnoradas).toEqual([]);
    expect(r.filas).toHaveLength(6);
    const queso = r.filas.find((f) => f.codigo === "003")!;
    expect(queso.unidad).toBe("KG");
    expect(queso.iva.toString()).toBe("10.5");
    expect(queso.stock!.toString()).toBe("4.5");
    expect(r.filas.find((f) => f.codigo === "001")!.barras).toEqual(["7790001000011"]);
    // 1,125 kg es un número de Excel: nunca se lee como 1125
    expect(r.filas.find((f) => f.codigo === "006")!.stock!.toString()).toBe("1.125");
    expect(r.filas.find((f) => f.codigo === "001")!.precio!.toString()).toBe("2100");
  });
});

describe("tope por archivo", () => {
  it("rechaza archivos de más de 500 filas con un mensaje claro", () => {
    const matriz = [["nombre"], ...Array.from({ length: 501 }, (_, i) => [`P${i}`])];
    const r = interpretarMatriz(matriz, []);
    expect(r.filas).toHaveLength(0);
    expect(r.errores[0].mensaje).toMatch(/máximo por vez es 500/);
    expect(interpretarMatriz(matriz.slice(0, 501), []).errores).toEqual([]);
  });
});
