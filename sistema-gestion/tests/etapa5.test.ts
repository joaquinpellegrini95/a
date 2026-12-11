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

describe("borrar datos de prueba y puesta en marcha", () => {
  const PASS = "clave-de-prueba-1";
  beforeEach(async () => {
    const bcrypt = (await import("bcryptjs")).default;
    await db.usuario.update({ where: { id: admin.id }, data: { passwordHash: await bcrypt.hash(PASS, 4) } });
  });

  it("vacía productos, ventas, cajas, etc. y conserva usuarios, negocio, medios de pago y listas; la numeración vuelve a 1", async () => {
    const { borrarDatosDePrueba } = await import("@/lib/reinicio");
    await db.cliente.create({ data: { nombre: "Prueba" } });
    await db.configuracion.upsert({ where: { id: 1 }, update: { nombreNegocio: "Almacén Don Pepe" }, create: { id: 1, nombreNegocio: "Almacén Don Pepe" } });
    await db.medioPago.update({ where: { id: efectivo.id }, data: { comisionPorcentaje: 2.5 } });
    await vender();
    const antes = { medios: await db.medioPago.count(), listas: await db.listaPrecio.count(), usuarios: await db.usuario.count() };
    await borrarDatosDePrueba({ usuarioId: admin.id, password: PASS, frase: "BORRAR TODO" });
    for (const n of [await db.producto.count(), await db.venta.count(), await db.caja.count(), await db.cliente.count(), await db.movimientoStock.count(), await db.precioProducto.count(), await db.numerador.count()]) expect(n).toBe(0);
    expect(await db.medioPago.count()).toBe(antes.medios);
    expect(await db.listaPrecio.count()).toBe(antes.listas);
    expect(await db.usuario.count()).toBe(antes.usuarios);
    expect((await db.configuracion.findUniqueOrThrow({ where: { id: 1 } })).nombreNegocio).toBe("Almacén Don Pepe");
    expect((await db.medioPago.findUniqueOrThrow({ where: { id: efectivo.id } })).comisionPorcentaje.toString()).toBe("2.5");
    expect(await db.auditoria.count({ where: { accion: "borrado_datos_de_prueba" } })).toBe(1);
    // y el sistema sigue funcionando: se puede cargar un producto y vender desde el número 1
    const p = await crearProductoConPrecio("Z", { costo: 1, precio: 10, stock: 5 }, admin.id);
    await abrirCaja(admin.id, 0);
    const r = await crearVenta({ usuarioId: admin.id, rol: "ADMINISTRADOR", items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ medioPagoId: efectivo.id, monto: 10 }] });
    expect(r.numero).toBe(1);
  });

  it("exige la frase, la contraseña del administrador y ser administrador", async () => {
    const { borrarDatosDePrueba } = await import("@/lib/reinicio");
    await expect(borrarDatosDePrueba({ usuarioId: admin.id, password: PASS, frase: "borrar" })).rejects.toThrow(/exactamente/);
    await expect(borrarDatosDePrueba({ usuarioId: admin.id, password: "otra", frase: "BORRAR TODO" })).rejects.toThrow(/contraseña/);
    const enc = await db.usuario.create({ data: { nombre: "Enc", usuario: "enc", rol: "ENCARGADO", passwordHash: admin.id ? (await db.usuario.findUniqueOrThrow({ where: { id: admin.id } })).passwordHash : "x" } });
    await expect(borrarDatosDePrueba({ usuarioId: enc.id, password: PASS, frase: "BORRAR TODO" })).rejects.toThrow(/administrador/);
    expect(await db.producto.count()).toBe(1); // no se borró nada
  });

  it("después de confirmar la puesta en marcha ya no se puede borrar nada", async () => {
    const { borrarDatosDePrueba, confirmarPuestaEnMarcha } = await import("@/lib/reinicio");
    await expect(confirmarPuestaEnMarcha({ usuarioId: admin.id, password: "mal" })).rejects.toThrow(/contraseña/);
    await confirmarPuestaEnMarcha({ usuarioId: admin.id, password: PASS });
    await expect(borrarDatosDePrueba({ usuarioId: admin.id, password: PASS, frase: "BORRAR TODO" })).rejects.toThrow(/ya no se pueden borrar|ya está en uso/);
    expect(await db.producto.count()).toBe(1);
  });
});
