import ExcelJS from "exceljs";
import Papa from "papaparse";
import { formatearValor, totalesDe, type ResultadoReporte, type TipoColumna } from "@/lib/reportes";

const aComa = (v: string) => v.replace(".", ",");

function valorCsv(v: string | null, tipo: TipoColumna): string {
  if (v === null) return "";
  if (tipo === "dinero" || tipo === "cantidad" || tipo === "numero" || tipo === "porcentaje") return aComa(v);
  if (tipo === "fecha") return formatearValor(v, "fecha");
  return v;
}

/** CSV para Excel en español: separador ";", decimales con coma y BOM UTF-8. */
export function reporteACsv(titulo: string, periodo: string | null, r: ResultadoReporte): string {
  const totales = totalesDe(r);
  const filas: string[][] = [[titulo], ...(periodo ? [[periodo]] : []), [], r.columnas.map((c) => c.titulo)];
  for (const f of r.filas) filas.push(r.columnas.map((c) => valorCsv(f[c.clave] ?? null, c.tipo)));
  if (Object.keys(totales).length) filas.push(r.columnas.map((c, i) => (c.clave in totales ? aComa(totales[c.clave]) : i === 0 ? "TOTAL" : "")));
  if (r.resumen.length) {
    filas.push([]);
    for (const s of r.resumen) filas.push([s.etiqueta, valorCsv(s.valor, s.tipo)]);
  }
  if (r.nota) filas.push([], [r.nota]);
  return "﻿" + Papa.unparse(filas, { delimiter: ";", newline: "\r\n" });
}

const FORMATO_EXCEL: Partial<Record<TipoColumna, string>> = {
  dinero: '"$" #,##0.00',
  cantidad: "#,##0.###",
  numero: "#,##0",
  porcentaje: '0.0"%"',
};

export async function reporteAXlsx(titulo: string, periodo: string | null, r: ResultadoReporte): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const hoja = wb.addWorksheet(titulo.slice(0, 31).replace(/[\\/?*[\]:]/g, " "));
  hoja.addRow([titulo]).font = { bold: true, size: 14 };
  if (periodo) hoja.addRow([periodo]);
  hoja.addRow([]);
  const enc = hoja.addRow(r.columnas.map((c) => c.titulo));
  enc.font = { bold: true };
  const filaEnc = enc.number;
  for (const f of r.filas) {
    hoja.addRow(
      r.columnas.map((c) => {
        const v = f[c.clave] ?? null;
        if (v === null || v === "") return null;
        if (c.tipo === "dinero" || c.tipo === "cantidad" || c.tipo === "numero" || c.tipo === "porcentaje") return Number(v);
        if (c.tipo === "fecha") return formatearValor(v, "fecha");
        return v;
      }),
    );
  }
  const totales = totalesDe(r);
  if (Object.keys(totales).length) {
    const fila = hoja.addRow(r.columnas.map((c, i) => (c.clave in totales ? Number(totales[c.clave]) : i === 0 ? "TOTAL" : null)));
    fila.font = { bold: true };
  }
  r.columnas.forEach((c, i) => {
    const col = hoja.getColumn(i + 1);
    col.width = c.tipo === "texto" ? 34 : 16;
    const fmt = FORMATO_EXCEL[c.tipo];
    if (fmt) col.numFmt = fmt;
    if (c.tipo !== "texto" && c.tipo !== "fecha") col.alignment = { horizontal: "right" };
  });
  hoja.getRow(1).numFmt = "General";
  hoja.views = [{ state: "frozen", ySplit: filaEnc }];
  if (r.resumen.length) {
    hoja.addRow([]);
    for (const s of r.resumen) {
      const fila = hoja.addRow([s.etiqueta, s.tipo === "texto" ? s.valor : Number(s.valor)]);
      const fmt = FORMATO_EXCEL[s.tipo];
      if (fmt) fila.getCell(2).numFmt = fmt;
    }
  }
  if (r.nota) {
    hoja.addRow([]);
    hoja.addRow([r.nota]).font = { italic: true };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
