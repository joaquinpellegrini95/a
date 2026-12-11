import Papa from "papaparse";
import ExcelJS from "exceljs";
import type { UnidadMedida } from "@prisma/client";
import { D, parsearNumero, type Decimal } from "@/lib/dinero";

/* ------------------------------------------------------------------ */
/* Lectura de archivos (Excel / CSV)                                   */
/* ------------------------------------------------------------------ */

export type FilaCruda = Record<string, string>;

function valorCelda(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  // Un número real de Excel nunca usa punto de miles: 1.125 es uno con ciento veinticinco milésimos, no 1125.
  if (typeof v === "number") return String(v).replace(".", ",");
  if (typeof v === "string") return v.trim();
  if (typeof v === "boolean") return v ? "1" : "0";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("result" in v && v.result !== undefined) return valorCelda(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((t) => t.text).join("").trim();
    if ("text" in v && typeof v.text === "string") return v.text.trim();
  }
  return String(v).trim();
}

function decodificarTexto(buffer: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/^﻿/, "");
  } catch {
    // Excel en español guarda los CSV "normales" en Windows-1252.
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

/** Devuelve una matriz de textos: la primera fila son los encabezados. */
export async function leerMatriz(buffer: Buffer, nombreArchivo: string): Promise<string[][]> {
  const nombre = nombreArchivo.toLowerCase();
  if (nombre.endsWith(".csv") || nombre.endsWith(".txt")) {
    const res = Papa.parse<string[]>(decodificarTexto(buffer), { skipEmptyLines: "greedy" });
    return res.data.map((fila) => fila.map((c) => String(c ?? "").trim()));
  }
  if (nombre.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const hoja = wb.worksheets[0];
    if (!hoja) return [];
    const filas: string[][] = [];
    const columnas = hoja.columnCount;
    hoja.eachRow({ includeEmpty: false }, (row) => {
      const celdas: string[] = [];
      for (let c = 1; c <= columnas; c++) celdas.push(valorCelda(row.getCell(c).value));
      if (celdas.some((c) => c !== "")) filas.push(celdas);
    });
    return filas;
  }
  throw new Error("Formato no soportado. Usá un archivo .xlsx o .csv.");
}

/* ------------------------------------------------------------------ */
/* Interpretación y validación                                          */
/* ------------------------------------------------------------------ */

export function normalizarEncabezado(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

const ALIAS: Record<string, string> = {
  codigo: "codigo", cod: "codigo", sku: "codigo", codigo_interno: "codigo",
  nombre: "nombre", descripcion: "nombre", producto: "nombre", articulo: "nombre",
  codigos_barras: "barras", codigo_barras: "barras", codigo_de_barras: "barras", codigos_de_barras: "barras",
  barras: "barras", ean: "barras",
  categoria: "categoria", rubro: "categoria",
  marca: "marca",
  proveedor: "proveedor",
  unidad: "unidad",
  iva: "iva", alicuota: "iva", alicuota_iva: "iva",
  costo: "costo", precio_costo: "costo", precio_de_costo: "costo",
  precio: "precio", precio_venta: "precio", precio_de_venta: "precio", precio_lista_general: "precio",
  stock: "stock", stock_actual: "stock", cantidad: "stock",
  stock_minimo: "stockMinimo", minimo: "stockMinimo",
};

/** Tope por archivo: la importación corre en una sola operación del servidor y tiene un tiempo máximo. */
export const MAX_FILAS_IMPORTACION = 500;

export const ALICUOTAS_VALIDAS = ["0", "10.5", "21", "27"] as const;

const UNIDADES: Record<string, UnidadMedida> = {
  unidad: "UNIDAD", unidades: "UNIDAD", u: "UNIDAD", un: "UNIDAD", uni: "UNIDAD",
  kg: "KG", kilo: "KG", kilos: "KG", kilogramo: "KG", kilogramos: "KG",
  m: "METRO", mt: "METRO", mts: "METRO", metro: "METRO", metros: "METRO",
  l: "LITRO", lt: "LITRO", lts: "LITRO", litro: "LITRO", litros: "LITRO",
};

export interface FilaImportada {
  fila: number; // número de fila en el archivo (la 1 es el encabezado)
  codigo?: string;
  nombre: string;
  barras: string[];
  categoria?: string;
  marca?: string;
  proveedor?: string;
  unidad: UnidadMedida;
  iva: Decimal;
  costo?: Decimal;
  precio?: Decimal; // Lista general
  preciosExtra: { lista: string; precio: Decimal }[];
  stock?: Decimal;
  stockMinimo?: Decimal;
}

export interface ErrorImportacion {
  fila: number;
  mensaje: string;
}

export interface LecturaImportacion {
  filas: FilaImportada[];
  errores: ErrorImportacion[];
  columnasIgnoradas: string[];
}

export function interpretarMatriz(
  matriz: string[][],
  /** Nombres de las listas de precios existentes distintas de la general (para columnas "precio mayorista"). */
  otrasListas: string[],
): LecturaImportacion {
  const resultado: LecturaImportacion = { filas: [], errores: [], columnasIgnoradas: [] };
  if (matriz.length === 0) {
    resultado.errores.push({ fila: 1, mensaje: "El archivo está vacío." });
    return resultado;
  }
  if (matriz.length - 1 > MAX_FILAS_IMPORTACION) {
    resultado.errores.push({ fila: 1, mensaje: `El archivo tiene ${matriz.length - 1} filas y el máximo por vez es ${MAX_FILAS_IMPORTACION}. Dividilo en dos o más archivos e importalos de a uno.` });
    return resultado;
  }
  const encabezados = matriz[0].map(normalizarEncabezado);
  const listasPorClave = new Map(otrasListas.map((n) => [normalizarEncabezado(n), n]));

  type Destino = { campo: string } | { lista: string };
  const destinos: (Destino | null)[] = encabezados.map((h, i) => {
    if (ALIAS[h]) return { campo: ALIAS[h] };
    const m = h.match(/^precio_(.+)$/);
    if (m && listasPorClave.has(m[1])) return { lista: listasPorClave.get(m[1])! };
    if (h) resultado.columnasIgnoradas.push(matriz[0][i]);
    return null;
  });

  const campos = new Set(destinos.filter((d): d is { campo: string } => !!d && "campo" in d).map((d) => d.campo));
  if (!campos.has("nombre")) {
    resultado.errores.push({ fila: 1, mensaje: 'Falta la columna "nombre".' });
    return resultado;
  }

  const codigosVistos = new Map<string, number>();
  const barrasVistas = new Map<string, number>();

  for (let r = 1; r < matriz.length; r++) {
    const celdas = matriz[r];
    const nFila = r + 1;
    const crudo: Record<string, string> = {};
    const extras: { lista: string; texto: string }[] = [];
    destinos.forEach((d, i) => {
      const texto = (celdas[i] ?? "").trim();
      if (!d || texto === "") return;
      if ("campo" in d) crudo[d.campo] = texto;
      else extras.push({ lista: d.lista, texto });
    });
    if (Object.keys(crudo).length === 0 && extras.length === 0) continue; // fila vacía

    const errores: string[] = [];
    const numero = (campo: string, etiqueta: string, permitirNegativo = false): Decimal | undefined => {
      const t = crudo[campo];
      if (t === undefined) return undefined;
      const n = parsearNumero(t);
      if (n === null) {
        errores.push(`${etiqueta}: "${t}" no es un número válido.`);
        return undefined;
      }
      if (n.isNegative() && !permitirNegativo) {
        errores.push(`${etiqueta}: no puede ser negativo.`);
        return undefined;
      }
      return n;
    };

    const nombre = crudo.nombre?.trim();
    if (!nombre) errores.push("Falta el nombre del producto.");

    let unidad: UnidadMedida = "UNIDAD";
    if (crudo.unidad) {
      const u = UNIDADES[normalizarEncabezado(crudo.unidad)];
      if (!u) errores.push(`Unidad "${crudo.unidad}" no reconocida (usá unidad, kg, metro o litro).`);
      else unidad = u;
    }

    let iva = D(21);
    if (crudo.iva) {
      const n = parsearNumero(crudo.iva);
      if (n === null || !ALICUOTAS_VALIDAS.includes(n.toString() as (typeof ALICUOTAS_VALIDAS)[number])) {
        errores.push(`IVA "${crudo.iva}" inválido (usá 0, 10,5, 21 o 27).`);
      } else iva = n;
    }

    const costo = numero("costo", "Costo");
    const precio = numero("precio", "Precio");
    const stock = numero("stock", "Stock");
    const stockMinimo = numero("stockMinimo", "Stock mínimo");

    const preciosExtra: { lista: string; precio: Decimal }[] = [];
    for (const e of extras) {
      const n = parsearNumero(e.texto);
      if (n === null || n.isNegative()) errores.push(`Precio ${e.lista}: "${e.texto}" no es válido.`);
      else preciosExtra.push({ lista: e.lista, precio: n });
    }

    const codigo = crudo.codigo?.trim() || undefined;
    if (codigo) {
      const previa = codigosVistos.get(codigo.toLowerCase());
      if (previa) errores.push(`El código "${codigo}" ya aparece en la fila ${previa}.`);
      else codigosVistos.set(codigo.toLowerCase(), nFila);
    }

    const barras = crudo.barras ? [...new Set(crudo.barras.split(/[;|,\s]+/).map((b) => b.trim()).filter(Boolean))] : [];
    for (const b of barras) {
      const previa = barrasVistas.get(b);
      if (previa) errores.push(`El código de barras ${b} ya aparece en la fila ${previa}.`);
      else barrasVistas.set(b, nFila);
    }

    if (errores.length > 0) {
      for (const mensaje of errores) resultado.errores.push({ fila: nFila, mensaje });
      continue;
    }

    resultado.filas.push({
      fila: nFila,
      codigo,
      nombre: nombre!,
      barras,
      categoria: crudo.categoria?.trim() || undefined,
      marca: crudo.marca?.trim() || undefined,
      proveedor: crudo.proveedor?.trim() || undefined,
      unidad,
      iva,
      costo,
      precio,
      preciosExtra,
      stock,
      stockMinimo,
    });
  }

  if (resultado.filas.length === 0 && resultado.errores.length === 0) {
    resultado.errores.push({ fila: 2, mensaje: "El archivo no tiene productos." });
  }
  return resultado;
}

/* ------------------------------------------------------------------ */
/* Exportación                                                          */
/* ------------------------------------------------------------------ */

export interface FilaExportable {
  codigo: string;
  nombre: string;
  barras: string;
  categoria: string;
  marca: string;
  proveedor: string;
  unidad: string;
  iva: string;
  costo: string | null;
  precios: Record<string, string>; // nombre de lista -> precio
  stock: string;
  stockMinimo: string;
}

export const ETIQUETA_UNIDAD: Record<UnidadMedida, string> = {
  UNIDAD: "unidad",
  KG: "kg",
  METRO: "metro",
  LITRO: "litro",
};

export function encabezadosExportacion(listas: { nombre: string; esGeneral: boolean }[], conCostos: boolean): string[] {
  const base = ["codigo", "nombre", "codigos_barras", "categoria", "marca", "proveedor", "unidad", "iva"];
  if (conCostos) base.push("costo");
  for (const l of listas) base.push(l.esGeneral ? "precio" : `precio ${l.nombre}`);
  base.push("stock", "stock_minimo");
  return base;
}

function aMatriz(filas: FilaExportable[], listas: { nombre: string; esGeneral: boolean }[], conCostos: boolean): string[][] {
  return filas.map((f) => {
    const fila = [f.codigo, f.nombre, f.barras, f.categoria, f.marca, f.proveedor, f.unidad, f.iva];
    if (conCostos) fila.push(f.costo ?? "");
    for (const l of listas) fila.push(f.precios[l.nombre] ?? "");
    fila.push(f.stock, f.stockMinimo);
    return fila;
  });
}

function aNumeroExcel(s: string): number | string {
  const n = Number(s);
  return s !== "" && Number.isFinite(n) ? n : s;
}

export async function generarXlsx(
  filas: FilaExportable[],
  listas: { nombre: string; esGeneral: boolean }[],
  conCostos: boolean,
  nombreHoja = "Productos",
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const hoja = wb.addWorksheet(nombreHoja);
  const enc = encabezadosExportacion(listas, conCostos);
  hoja.addRow(enc).font = { bold: true };
  const textoCols = new Set([0, 2]); // código y barras siempre como texto
  for (const fila of aMatriz(filas, listas, conCostos)) {
    hoja.addRow(fila.map((v, i) => (textoCols.has(i) || i < 8 ? v : aNumeroExcel(v))));
  }
  hoja.columns.forEach((col, i) => {
    col.width = i === 1 ? 38 : i === 2 ? 22 : 14;
    if (textoCols.has(i)) col.numFmt = "@";
  });
  hoja.views = [{ state: "frozen", ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** CSV para Excel en español: separador ";" , decimales con coma y BOM UTF-8. */
export function generarCsv(
  filas: FilaExportable[],
  listas: { nombre: string; esGeneral: boolean }[],
  conCostos: boolean,
): string {
  const enc = encabezadosExportacion(listas, conCostos);
  const datos = aMatriz(filas, listas, conCostos).map((f, i) =>
    f.map((v, c) => (c >= 8 && v !== "" && Number.isFinite(Number(v)) ? v.replace(".", ",") : v)),
  );
  return "﻿" + Papa.unparse([enc, ...datos], { delimiter: ";", newline: "\r\n" });
}
