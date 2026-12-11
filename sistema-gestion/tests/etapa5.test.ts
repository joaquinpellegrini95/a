import { beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { abrirCaja } from "@/lib/caja";
import { anularVenta, crearVenta } from "@/lib/ventas";
import { cargarComprobanteManual, normalizarComprobanteManual, obtenerEmisor } from "@/lib/comprobantes";
import { generarExcelDeDatos } from "@/lib/exportar-datos";
import { crearProductoConPrecio, medio, reiniciarBase } from "./helpers";

let admin: { id: number };
let efectivo: { id: number };
let producto: { id: number };

beforeEach(async () => {
  admin = (await reiniciarBase()).admin;
  efectivo = await medio("EFECTIVO");
  producto = await crearProductoConPrecio("A", { costo: 100, precio: 200, stock: 50 }, admin.id);
  await abrirCaja(admin.id, 0);
});

const vender = (extra: object = {}) => crearVenta({ usuarioId: admin.id, rol: "ADMINISTRADOR", items: [{ productoId: producto.id, cantidad: 1 }], pagos: [{ medioPagoId: efectivo.id, monto: 200 }], ...extra });

describe("comprobantes (emisor manual)", () => {
  it("por ahora el sistema usa el emisor manual", () => {
    expect(obtenerEmisor().modo).toBe("manual");
  });

  it("valida tipo, número y punto de venta", () => {
    expect(normalizarComprobanteManual({})).toBeNull();
    expect(() => normalizarComprobanteManual({ numero: "123" })).toThrow(/tipo/);
    expect(() => normalizarComprobanteManual({ tipo: "B" })).toThrow(/número/);
    expect(() => normalizarComprobanteManual({ tipo: "Z", numero: "1" })).toThrow(/tipo/);
    expect(() => normalizarComprobanteManual({ tipo: "B", numero: "12 34" })).toThrow(/número/);
    expect(() => normalizarComprobanteManual({ tipo: "B", numero: "1", puntoVenta: "abc" })).toThrow(/punto de venta/);
    expect(normalizarComprobanteManual({ tipo: "B", puntoVenta: " 0001 ", numero: " 00001234 " })).toEqual({ tipo: "B", puntoVenta: "0001", numero: "00001234" });
  });

  it("una venta con comprobante guarda tipo, punto de venta y número; uno inválido la rechaza sin dejar nada", async () => {
    const r = await vender({ comprobante: { tipo: "C", puntoVenta: "0002", numero: "77" } });
    const v = await db.venta.findUniqueOrThrow({ where: { id: r.ventaId } });
    expect([v.tipoComprobante, v.puntoVenta, v.numeroComprobante]).toEqual(["C", "0002", "77"]);
    await expect(vender({ comprobante: { tipo: "B", numero: "con espacios" } })).rejects.toThrow(/número/);
    expect(await db.venta.count()).toBe(1);
    expect((await db.producto.findUniqueOrThrow({ where: { id: producto.id } })).stockActual.toString()).toBe("49");
  });

  it("se puede cargar el comprobante después, una sola vez, y no en una venta anulada", async () => {
    const r = await vender();
    await cargarComprobanteManual({ ventaId: r.ventaId, usuarioId: admin.id, tipo: "B", puntoVenta: "0001", numero: "100" });
    const v = await db.venta.findUniqueOrThrow({ where: { id: r.ventaId } });
    expect(v.numeroComprobante).toBe("100");
    await expect(cargarComprobanteManual({ ventaId: r.ventaId, usuarioId: admin.id, tipo: "B", numero: "101" })).rejects.toThrow(/ya tiene un comprobante/);
    expect(await db.auditoria.count({ where: { accion: "comprobante_cargado" } })).toBe(1);

    const r2 = await vender();
    await anularVenta({ ventaId: r2.ventaId, usuarioId: admin.id, motivo: "Error de carga" });
    await expect(cargarComprobanteManual({ ventaId: r2.ventaId, usuarioId: admin.id, tipo: "B", numero: "102" })).rejects.toThrow(/anulada/);
  });
});

describe("exportación de todos los datos", () => {
  it("genera un Excel con una hoja por tema y los datos cargados", async () => {
    await vender();
    const buf = await generarExcelDeDatos();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as never);
    const nombres = wb.worksheets.map((h) => h.name);
    expect(nombres).toEqual(expect.arrayContaining(["Productos", "Clientes", "Proveedores", "Ventas", "Detalle de ventas", "Compras", "Gastos", "Movimientos de caja", "Cuenta corriente clientes"]));
    const ventas = wb.getWorksheet("Ventas")!;
    expect(ventas.rowCount).toBe(2); // encabezado + 1 venta
    expect(ventas.getRow(2).getCell(6).value).toBe(200);
    const prods = wb.getWorksheet("Productos")!;
    expect(prods.getRow(2).getCell(8).value).toBe(200); // precio de la lista general
  });
});
