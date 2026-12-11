import { beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { abrirCaja, resumenCaja } from "@/lib/caja";
import { anularVenta, crearVenta, devolverItems } from "@/lib/ventas";
import { anularGasto, registrarGasto } from "@/lib/gastos";
import { buscarReporte, normalizarPeriodo, reportePermitido, reportesDisponibles, tablero, totalesVentas, totalesDe, type ResultadoReporte } from "@/lib/reportes";
import { reporteACsv, reporteAXlsx } from "@/lib/reportes-exportar";
import { hoyAR, sumarDias } from "@/lib/fecha";
import { D } from "@/lib/dinero";
import { crearProductoConPrecio, crearUsuario, medio, reiniciarBase } from "./helpers";

let admin: { id: number };
let vendedor: { id: number };
let efectivo: { id: number };
let transferencia: { id: number };
let tarjeta: { id: number };
let cuenta: { id: number };
let A: { id: number };
let B: { id: number };
const hoy = hoyAR();

async function correr(clave: string, ctx: { desde?: string; hasta?: string; id?: number; rol?: "ADMINISTRADOR" | "VENDEDOR" } = {}): Promise<ResultadoReporte> {
  return buscarReporte(clave)!.ejecutar({ desde: ctx.desde ?? hoy, hasta: ctx.hasta ?? hoy, usuario: { id: ctx.id ?? admin.id, rol: ctx.rol ?? "ADMINISTRADOR" } });
}
const fila = (r: ResultadoReporte, clave: string, valor: string) => r.filas.find((f) => f[clave] === valor)!;

beforeEach(async () => {
  admin = (await reiniciarBase()).admin;
  vendedor = await crearUsuario("vendedor", "VENDEDOR");
  efectivo = await medio("EFECTIVO");
  transferencia = await medio("TRANSFERENCIA");
  tarjeta = await medio("DEBITO");
  cuenta = await medio("CUENTA_CORRIENTE");
  await db.medioPago.update({ where: { id: tarjeta.id }, data: { comisionPorcentaje: 10 } });
  const cat = await db.categoria.create({ data: { nombre: "Almacén" } });
  A = await crearProductoConPrecio("A", { costo: 100, precio: 200, stock: 100 }, admin.id);
  B = await crearProductoConPrecio("B", { costo: 50, precio: 120, stock: 100 }, admin.id);
  await db.producto.update({ where: { id: A.id }, data: { categoriaId: cat.id } });
  await abrirCaja(admin.id, 1000);
  await abrirCaja(vendedor.id, 0);
});

/** Escenario: ventas en efectivo, tarjeta (10% de comisión) y transferencia (anulada), una devolución. */
async function escenario() {
  const v1 = await crearVenta({ usuarioId: admin.id, rol: "ADMINISTRADOR", items: [{ productoId: A.id, cantidad: 5 }], pagos: [{ medioPagoId: efectivo.id, monto: 1000 }] });
  const v2 = await crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: B.id, cantidad: 2 }], pagos: [{ medioPagoId: tarjeta.id, monto: 240 }] });
  const v3 = await crearVenta({ usuarioId: admin.id, rol: "ADMINISTRADOR", items: [{ productoId: A.id, cantidad: 1 }], pagos: [{ medioPagoId: transferencia.id, monto: 200 }] });
  await anularVenta({ ventaId: v3.ventaId, usuarioId: admin.id, motivo: "Se equivocó" });
  const item = await db.ventaItem.findFirstOrThrow({ where: { ventaId: v1.ventaId } });
  await devolverItems({ ventaId: v1.ventaId, usuarioId: admin.id, items: [{ ventaItemId: item.id, cantidad: 1 }], medioPagoId: efectivo.id, motivo: "Vino roto" });
  return { v1, v2, v3 };
}

describe("reportes de ventas y ganancia", () => {
  it("las ventas netas descuentan devoluciones y no cuentan lo anulado", async () => {
    await escenario();
    const t = await totalesVentas(hoy, hoy);
    expect(t.cantidad).toBe(2);
    expect(t.bruto.toFixed(2)).toBe("1240.00");
    expect(t.devoluciones.toFixed(2)).toBe("200.00");
    expect(t.neto.toFixed(2)).toBe("1040.00");
    const r = await correr("ventas-periodo");
    expect(r.filas).toHaveLength(1);
    expect(r.filas[0].neto).toBe("1040");
    expect(totalesDe(r).neto).toBe("1040");
    expect(r.filas[0].ticket).toBe("520");
  });

  it("ganancia = ventas − costo guardado − comisión; el resultado resta los gastos", async () => {
    await escenario();
    await registrarGasto({ usuarioId: admin.id, fecha: hoy, categoria: "ALQUILER", monto: 100, descripcion: "Alquiler del mes" });
    const r = await correr("ganancia");
    const res = Object.fromEntries(r.resumen.map((s) => [s.etiqueta, s.valor]));
    expect(res["Ventas netas"]).toBe("1040");
    expect(res["Costo de lo vendido"]).toBe("500"); // 4×100 (1 devuelto) + 2×50
    expect(res["Comisiones de medios de pago"]).toBe("24"); // 10% de 240
    expect(res["Ganancia bruta"]).toBe("516");
    expect(res["Gastos del período"]).toBe("100");
    expect(res["Resultado después de gastos"]).toBe("416");
    expect(r.filas[0].ganancia).toBe("516");
  });

  it("el costo guardado no cambia si después cambia el costo del producto", async () => {
    await escenario();
    await db.producto.update({ where: { id: A.id }, data: { costo: 999 } });
    const t = await totalesVentas(hoy, hoy);
    expect(t.costo.toFixed(2)).toBe("500.00");
  });

  it("por medio de pago: cuadra con las ventas y con la caja", async () => {
    await escenario();
    const r = await correr("ventas-medio");
    const tot = totalesDe(r);
    expect(tot.cobrado).toBe("1240"); // = suma de las ventas confirmadas
    expect(tot.devuelto).toBe("200");
    expect(tot.comision).toBe("24");
    const ef = fila(r, "medio", "Efectivo");
    expect(ef.neto).toBe("800");
    // lo mismo que dice la caja: ingresos por ventas − devoluciones en efectivo
    const caja = await db.movimientoCaja.findMany({ where: { medioPagoId: efectivo.id, origen: { in: ["VENTA", "ANULACION_VENTA", "DEVOLUCION"] } } });
    const neto = caja.reduce((a, m) => (m.tipo === "INGRESO" ? a.plus(m.monto) : a.minus(m.monto)), D(0));
    expect(neto.toFixed(2)).toBe("800.00");
  });

  it("por vendedor y por categoría", async () => {
    await escenario();
    const v = await correr("ventas-vendedor");
    expect(fila(v, "vendedor", "Admin Test").neto).toBe("800");
    expect(fila(v, "vendedor", "vendedor").neto).toBe("240");
    const c = await correr("ventas-categoria");
    expect(fila(c, "categoria", "Almacén").importe).toBe("800");
    expect(fila(c, "categoria", "Sin categoría").importe).toBe("240");
    expect(totalesDe(c).importe).toBe("1040");
  });

  it("productos más y menos vendidos", async () => {
    await escenario();
    const mas = await correr("productos-mas-vendidos");
    expect(mas.filas[0].codigo).toBe("A");
    expect(mas.filas[0].unidades).toBe("4");
    expect(mas.filas[1].codigo).toBe("B");
    await crearProductoConPrecio("C", { costo: 1, precio: 2, stock: 5 }, admin.id);
    const menos = await correr("productos-menos-vendidos");
    expect(menos.filas[0].codigo).toBe("C"); // no se vendió nada
    expect(menos.filas[0].unidades).toBe("0");
  });

  it("ganancia por producto", async () => {
    await escenario();
    const r = await correr("ganancia-productos");
    const a = fila(r, "codigo", "A");
    expect(a.ventas).toBe("800");
    expect(a.costo).toBe("400");
    expect(a.ganancia).toBe("400");
    expect(a.margen).toBe("50");
  });

  it("respeta el período: lo de hoy no aparece en días anteriores", async () => {
    await escenario();
    const ayer = sumarDias(hoy, -1);
    const t = await totalesVentas(ayer, ayer);
    expect(t.cantidad).toBe(0);
    expect((await correr("ventas-periodo", { desde: sumarDias(hoy, -10), hasta: ayer })).filas).toHaveLength(0);
    expect((await correr("ventas-periodo", { desde: sumarDias(hoy, -10), hasta: hoy })).filas).toHaveLength(1);
  });

  it("la cuenta corriente aparece como un medio más", async () => {
    const cli = await db.cliente.create({ data: { nombre: "Doña Rosa" } });
    await crearVenta({ usuarioId: admin.id, rol: "ADMINISTRADOR", clienteId: cli.id, items: [{ productoId: A.id, cantidad: 1 }], pagos: [{ medioPagoId: cuenta.id, monto: 200 }] });
    const r = await correr("ventas-medio");
    expect(fila(r, "medio", "Cuenta corriente").cobrado).toBe("200");
    const s = await correr("saldos-clientes");
    expect(s.filas[0].cliente).toBe("Doña Rosa");
    expect(s.filas[0].saldo).toBe("200");
  });

  it("tablero: ventas de hoy, del mes y ticket promedio", async () => {
    await escenario();
    const t = await tablero();
    expect(t.hoy.neto.toFixed(2)).toBe("1040.00");
    expect(t.mes.cantidad).toBe(2);
    expect(t.ticketPromedioMes.toFixed(2)).toBe("520.00");
    expect(t.gananciaMes.toFixed(2)).toBe("516.00");
    expect(t.variacionPct).toBeNull(); // sin ventas el mes anterior no hay con qué comparar
  });
});

describe("gastos", () => {
  it("un gasto sacado de la caja entra en el cierre y se revierte al anularlo", async () => {
    const caja = await db.caja.findFirstOrThrow({ where: { usuarioId: admin.id } });
    const g = await registrarGasto({ usuarioId: admin.id, fecha: hoy, categoria: "SERVICIOS", monto: 300, descripcion: "Luz", sacarDeCaja: true });
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toFixed(2)).toBe("700.00");
    const mov = await correr("caja-movimientos");
    expect(fila(mov, "origen", "Gasto").egresos).toBe("300");
    await anularGasto({ gastoId: g.id, usuarioId: admin.id, motivo: "Duplicado" });
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toFixed(2)).toBe("1000.00");
    expect(totalesDe(await correr("gastos")).monto ?? "0").toBe("0");
    await expect(anularGasto({ gastoId: g.id, usuarioId: admin.id, motivo: "Otra vez" })).rejects.toThrow(/ya estaba anulado/);
  });

  it("sacar de la caja exige caja abierta; sin esa opción se anota igual", async () => {
    const otro = await crearUsuario("otro", "ENCARGADO");
    await expect(registrarGasto({ usuarioId: otro.id, fecha: hoy, categoria: "OTROS", monto: 10, descripcion: "Café", sacarDeCaja: true })).rejects.toThrow(/Abrí tu caja/);
    await registrarGasto({ usuarioId: otro.id, fecha: hoy, categoria: "OTROS", monto: 10, descripcion: "Café" });
    expect(await db.movimientoCaja.count({ where: { origen: "GASTO" } })).toBe(0);
    expect(totalesDe(await correr("gastos")).monto).toBe("10");
  });

  it("valida monto, descripción y fecha", async () => {
    await expect(registrarGasto({ usuarioId: admin.id, fecha: hoy, categoria: "OTROS", monto: 0, descripcion: "algo" })).rejects.toThrow(/mayor a cero/);
    await expect(registrarGasto({ usuarioId: admin.id, fecha: hoy, categoria: "OTROS", monto: 5, descripcion: "" })).rejects.toThrow(/Contá/);
    await expect(registrarGasto({ usuarioId: admin.id, fecha: "31/12/2026", categoria: "OTROS", monto: 5, descripcion: "algo" })).rejects.toThrow(/fecha/);
  });

  it("los gastos se filtran por fecha", async () => {
    await registrarGasto({ usuarioId: admin.id, fecha: sumarDias(hoy, -40), categoria: "ALQUILER", monto: 500, descripcion: "Viejo" });
    await registrarGasto({ usuarioId: admin.id, fecha: hoy, categoria: "ALQUILER", monto: 700, descripcion: "Nuevo" });
    expect(totalesDe(await correr("gastos", { desde: hoy.slice(0, 8) + "01", hasta: hoy })).monto).toBe("700");
    expect(totalesDe(await correr("gastos", { desde: sumarDias(hoy, -60), hasta: hoy })).monto).toBe("1200");
  });
});

describe("stock, saldos y permisos", () => {
  it("valor del stock a costo y a precio; productos bajo el mínimo", async () => {
    await db.producto.update({ where: { id: A.id }, data: { stockMinimo: 500 } });
    const v = await correr("stock-valor");
    const res = Object.fromEntries(v.resumen.map((s) => [s.etiqueta, s.valor]));
    expect(res["Stock a costo"]).toBe("15000"); // 100×100 + 100×50
    expect(res["Stock a precio de venta"]).toBe("32000"); // 100×200 + 100×120
    const bajo = await correr("stock-bajo");
    expect(bajo.filas.map((f) => f.codigo)).toEqual(["A"]);
    expect(bajo.filas[0].faltan).toBe("400");
  });

  it("saldos de proveedores", async () => {
    const p = await db.proveedor.create({ data: { razonSocial: "Distribuidora" } });
    await db.proveedor.update({ where: { id: p.id }, data: { saldo: 1500 } });
    const r = await correr("saldos-proveedores");
    expect(r.filas).toEqual([{ proveedor: "Distribuidora", telefono: "", saldo: "1500" }]);
  });

  it("el vendedor solo ve 'Mis ventas de hoy', con sus propias ventas y sin costos", async () => {
    await escenario();
    expect(reportesDisponibles("VENDEDOR").map((r) => r.clave)).toEqual(["mis-ventas"]);
    for (const r of ["ganancia", "stock-valor", "ventas-periodo", "gastos"]) expect(reportePermitido(buscarReporte(r)!, "VENDEDOR")).toBe(false);
    const r = await correr("mis-ventas", { id: vendedor.id, rol: "VENDEDOR" });
    expect(r.filas).toHaveLength(1);
    expect(r.filas[0].neto).toBe("240");
    expect(r.columnas.map((c) => c.clave)).not.toContain("costo");
    const otro = await correr("mis-ventas", { id: admin.id });
    expect(otro.filas).toHaveLength(1);
    expect(otro.filas[0].neto).toBe("800");
  });

  it("administrador y encargado ven todos los reportes salvo 'mis ventas'", async () => {
    for (const rol of ["ADMINISTRADOR", "ENCARGADO"] as const) {
      const claves = reportesDisponibles(rol).map((r) => r.clave);
      expect(claves).toContain("ganancia");
      expect(claves).not.toContain("mis-ventas");
    }
  });

  it("el período se normaliza: fechas inválidas y desde > hasta", () => {
    const def = normalizarPeriodo(undefined, undefined);
    expect(def.hasta).toBe(hoyAR());
    expect(def.desde.endsWith("-01")).toBe(true);
    expect(normalizarPeriodo("2026-05-10", "2026-05-01")).toEqual({ desde: "2026-05-01", hasta: "2026-05-10" });
    expect(normalizarPeriodo("basura", "2026-05-01").desde.endsWith("-01")).toBe(true);
  });
});

describe("exportación", () => {
  it("CSV con separador ';' y decimales con coma; Excel con números reales", async () => {
    await escenario();
    const r = await correr("ganancia");
    const csv = reporteACsv("Ganancia por día", "Del 01/12/2026 al 11/12/2026", r);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("Ganancia por día");
    expect(csv).toContain(";516;"); // sin decimales cuando son enteros
    const conDecimales = reporteACsv("x", null, { columnas: [{ clave: "d", titulo: "Detalle", tipo: "texto" }, { clave: "m", titulo: "Monto", tipo: "dinero", totalizar: true }], filas: [{ d: "a", m: "1234.5" }], resumen: [] });
    expect(conDecimales).toContain("1234,5");
    expect(conDecimales).toContain("TOTAL");

    const buf = await reporteAXlsx("Ganancia por día", null, r);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as never);
    const hoja = wb.worksheets[0];
    let encontrada = false;
    hoja.eachRow((row) => {
      row.eachCell((c) => {
        if (c.value === 516) encontrada = true;
      });
    });
    expect(encontrada).toBe(true);
  });
});
