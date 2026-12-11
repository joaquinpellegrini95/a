import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { abrirCaja, cerrarCaja, movimientoManual, resumenCaja } from "@/lib/caja";
import { anularPresupuesto, anularVenta, crearPresupuesto, crearVenta, devolverItems } from "@/lib/ventas";
import { moverStock } from "@/lib/stock";
import { crearProductoConPrecio, crearUsuario, medio, reiniciarBase } from "./helpers";

let admin: { id: number };
let vendedor: { id: number };
let encargado: { id: number };
let efectivo: { id: number };
let transferencia: { id: number };
let tarjeta: { id: number };

beforeEach(async () => {
  admin = (await reiniciarBase()).admin;
  vendedor = await crearUsuario("vendedor", "VENDEDOR");
  encargado = await crearUsuario("encargado", "ENCARGADO");
  efectivo = await medio("EFECTIVO");
  transferencia = await medio("TRANSFERENCIA");
  tarjeta = await medio("DEBITO");
});

const vender = (usuarioId: number, rol: "VENDEDOR" | "ENCARGADO" | "ADMINISTRADOR", productoId: number, cantidad: number, medioPagoId: number, monto: number, extra: object = {}) =>
  crearVenta({ usuarioId, rol, items: [{ productoId, cantidad }], pagos: [{ medioPagoId, monto }], ...extra });

async function stockDe(id: number) {
  return (await db.producto.findUniqueOrThrow({ where: { id } })).stockActual.toString();
}

async function invarianteStock() {
  for (const p of await db.producto.findMany()) {
    const s = await db.movimientoStock.aggregate({ where: { productoId: p.id }, _sum: { cantidad: true } });
    expect(p.stockActual.toString(), `stock de ${p.codigo}`).toBe((s._sum.cantidad ?? 0).toString());
  }
}

describe("caja", () => {
  it("regla 4: no se puede vender sin caja abierta", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    await expect(vender(vendedor.id, "VENDEDOR", p.id, 1, efectivo.id, 100)).rejects.toThrow(/Abrí tu caja/);
    expect(await db.venta.count()).toBe(0);
    expect(await stockDe(p.id)).toBe("10");
  });

  it("regla 4: cada usuario tiene como máximo una caja abierta, pero puede abrir otra después de cerrar", async () => {
    const c = await abrirCaja(vendedor.id, 1000);
    await expect(abrirCaja(vendedor.id, 500)).rejects.toThrow(/Ya tenés una caja abierta/);
    await abrirCaja(encargado.id, 0); // otro usuario, sin problema
    await cerrarCaja({ cajaId: c.id, usuarioId: vendedor.id, contadoEfectivo: 1000 });
    await abrirCaja(vendedor.id, 200);
    expect(await db.caja.count({ where: { usuarioId: vendedor.id } })).toBe(2);
  });

  it("solo se puede cerrar la propia caja y no dos veces", async () => {
    const c = await abrirCaja(vendedor.id, 0);
    await expect(cerrarCaja({ cajaId: c.id, usuarioId: encargado.id, contadoEfectivo: 0 })).rejects.toThrow(/propia caja/);
    await cerrarCaja({ cajaId: c.id, usuarioId: vendedor.id, contadoEfectivo: 0 });
    await expect(cerrarCaja({ cajaId: c.id, usuarioId: vendedor.id, contadoEfectivo: 0 })).rejects.toThrow(/ya está cerrada/);
  });

  it("movimientos manuales entran en lo esperado del cierre", async () => {
    const c = await abrirCaja(vendedor.id, 1000);
    await movimientoManual({ usuarioId: vendedor.id, tipo: "EGRESO", medioPagoId: efectivo.id, monto: 300, categoria: "Gastos", descripcion: "Bolsas" });
    await movimientoManual({ usuarioId: vendedor.id, tipo: "INGRESO", medioPagoId: efectivo.id, monto: 50, categoria: "Otros", descripcion: "Cambio" });
    const r = await resumenCaja(c.id);
    expect(r.esperadoEfectivo.toString()).toBe("750");
    await expect(movimientoManual({ usuarioId: admin.id, tipo: "INGRESO", medioPagoId: efectivo.id, monto: 1, categoria: "x", descripcion: "x" })).rejects.toThrow(/Abrí tu caja/);
  });
});

describe("venta", () => {
  it("regla 2: descuenta stock, registra caja y guarda costo y alícuota, con numeración correlativa", async () => {
    const p = await crearProductoConPrecio("A", { costo: 60, precio: 100, stock: 10 }, admin.id);
    const caja = await abrirCaja(vendedor.id, 0);
    const r1 = await vender(vendedor.id, "VENDEDOR", p.id, 3, efectivo.id, 300);
    const r2 = await vender(vendedor.id, "VENDEDOR", p.id, 2, transferencia.id, 200);
    expect([r1.numero, r2.numero]).toEqual([1, 2]);
    expect(await stockDe(p.id)).toBe("5");
    const v = await db.venta.findUniqueOrThrow({ where: { id: r1.ventaId }, include: { items: true, pagos: true } });
    expect(v.total.toString()).toBe("300");
    expect(v.items[0]).toMatchObject({ cantidad: expect.anything(), codigo: "A" });
    expect(v.items[0].costoUnitario.toString()).toBe("60");
    expect(v.items[0].alicuotaIva.toString()).toBe("21");
    const res = await resumenCaja(caja.id);
    expect(res.medios.find((m) => m.tipo === "EFECTIVO")!.esperado.toString()).toBe("300");
    expect(res.medios.find((m) => m.tipo === "TRANSFERENCIA")!.esperado.toString()).toBe("200");
    await invarianteStock();
  });

  it("regla 3: el vuelto no entra a la caja", async () => {
    const p = await crearProductoConPrecio("A", { precio: 750, stock: 10 }, admin.id);
    const caja = await abrirCaja(vendedor.id, 0);
    const r = await crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ medioPagoId: efectivo.id, monto: 750, entregado: 1000 }] });
    expect(r.vuelto).toBe("250.00");
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toString()).toBe("750");
  });

  it("pago con varios medios en la misma venta", async () => {
    const p = await crearProductoConPrecio("A", { precio: 1000, stock: 10 }, admin.id);
    const caja = await abrirCaja(vendedor.id, 0);
    await crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ medioPagoId: efectivo.id, monto: 400 }, { medioPagoId: tarjeta.id, monto: 600 }] });
    const r = await resumenCaja(caja.id);
    expect(r.medios.map((m) => [m.tipo, m.esperado.toString()])).toEqual([["EFECTIVO", "400"], ["TRANSFERENCIA", "0"], ["DEBITO", "600"], ["QR", "0"]]);
    await expect(crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ medioPagoId: efectivo.id, monto: 400 }] })).rejects.toThrow(/no cubren/);
  });

  it("guarda la comisión del medio de pago al momento de vender", async () => {
    await db.medioPago.update({ where: { id: tarjeta.id }, data: { comisionPorcentaje: 3.5 } });
    const p = await crearProductoConPrecio("A", { precio: 1000, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    const r = await vender(vendedor.id, "VENDEDOR", p.id, 1, tarjeta.id, 1000);
    // si después cambia la comisión, la venta ya guardada no cambia
    await db.medioPago.update({ where: { id: tarjeta.id }, data: { comisionPorcentaje: 10 } });
    const pago = await db.ventaPago.findFirstOrThrow({ where: { ventaId: r.ventaId } });
    expect(pago.comision.toString()).toBe("35");
  });

  it("regla 5: por defecto vende con stock en cero o negativo y avisa; con la opción activada, bloquea y no deja nada", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 1 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    const r = await vender(vendedor.id, "VENDEDOR", p.id, 3, efectivo.id, 300);
    expect(r.advertenciasStock).toEqual([{ producto: "Producto A", stock: "-2" }]);

    await db.configuracion.update({ where: { id: 1 }, data: { permitirStockNegativo: false } });
    const antes = await db.venta.count();
    await expect(vender(vendedor.id, "VENDEDOR", p.id, 1, efectivo.id, 100)).rejects.toThrow(/No hay stock suficiente/);
    expect(await db.venta.count()).toBe(antes);
    expect(await stockDe(p.id)).toBe("-2");
    // el número no se gastó: la próxima venta correcta recibe el siguiente
    await db.configuracion.update({ where: { id: 1 }, data: { permitirStockNegativo: true } });
    const ok = await vender(vendedor.id, "VENDEDOR", p.id, 1, efectivo.id, 100);
    expect(ok.numero).toBe(2);
  });

  it("regla 6: ventas simultáneas del mismo producto no pierden stock y los números quedan correlativos sin saltos", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 100 }, admin.id);
    const usuarios = [vendedor, encargado, admin];
    for (const u of usuarios) await abrirCaja(u.id, 0);
    const trabajos = Array.from({ length: 24 }, (_, i) => vender(usuarios[i % 3].id, i % 3 === 0 ? "VENDEDOR" : "ENCARGADO", p.id, 1, efectivo.id, 100));
    const resultados = await Promise.all(trabajos);
    expect(await stockDe(p.id)).toBe("76");
    expect(resultados.map((r) => r.numero).sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    await invarianteStock();
  });

  it("regla 8: un cambio de precio no modifica ventas ya guardadas", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    const r = await vender(vendedor.id, "VENDEDOR", p.id, 2, efectivo.id, 200);
    await db.precioProducto.updateMany({ where: { productoId: p.id }, data: { precio: 999 } });
    await db.producto.update({ where: { id: p.id }, data: { costo: 500 } });
    const v = await db.venta.findUniqueOrThrow({ where: { id: r.ventaId }, include: { items: true } });
    expect(v.total.toString()).toBe("200");
    expect(v.items[0].precioUnitario.toString()).toBe("100");
    expect(v.items[0].costoUnitario.toString()).toBe("0");
  });

  it("el servidor usa el precio de la base y rechaza productos sin precio, dados de baja o cantidades inválidas", async () => {
    const sinPrecio = await db.producto.create({ data: { codigo: "S", nombre: "Sin precio" } });
    const baja = await crearProductoConPrecio("B", { precio: 10, stock: 1 }, admin.id);
    await db.producto.update({ where: { id: baja.id }, data: { activo: false } });
    const unidad = await crearProductoConPrecio("U", { precio: 10, stock: 5 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    await expect(vender(vendedor.id, "VENDEDOR", sinPrecio.id, 1, efectivo.id, 1)).rejects.toThrow(/no tiene precio/);
    await expect(vender(vendedor.id, "VENDEDOR", baja.id, 1, efectivo.id, 10)).rejects.toThrow(/dado de baja/);
    await expect(vender(vendedor.id, "VENDEDOR", unidad.id, 1.5, efectivo.id, 15)).rejects.toThrow(/número entero/);
    await expect(vender(vendedor.id, "VENDEDOR", unidad.id, 0, efectivo.id, 0)).rejects.toThrow(/mayor a cero/);
  });

  it("vende por peso con decimales", async () => {
    const p = await crearProductoConPrecio("K", { precio: 1000, stock: 10, unidad: "KG" }, admin.id);
    await abrirCaja(vendedor.id, 0);
    const r = await vender(vendedor.id, "VENDEDOR", p.id, 0.75, efectivo.id, 750);
    expect(r.total).toBe("750.00");
    expect(await stockDe(p.id)).toBe("9.25");
  });

  it("regla 13: redondea el efectivo al múltiplo configurado cuando todo se paga en efectivo", async () => {
    await db.configuracion.update({ where: { id: 1 }, data: { redondeoEfectivo: 10 } });
    const p = await crearProductoConPrecio("A", { precio: 1234, stock: 10 }, admin.id);
    const caja = await abrirCaja(vendedor.id, 0);
    const r = await vender(vendedor.id, "VENDEDOR", p.id, 1, efectivo.id, 1230);
    expect(r.total).toBe("1230.00");
    expect((await db.venta.findUniqueOrThrow({ where: { id: r.ventaId } })).redondeo.toString()).toBe("-4");
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toString()).toBe("1230");
  });

  it("guarda el comprobante emitido por fuera", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    const r = await vender(vendedor.id, "VENDEDOR", p.id, 1, efectivo.id, 100, { comprobante: { tipo: "B", puntoVenta: "0003", numero: "00001234" } });
    const v = await db.venta.findUniqueOrThrow({ where: { id: r.ventaId } });
    expect([v.tipoComprobante, v.puntoVenta, v.numeroComprobante]).toEqual(["B", "0003", "00001234"]);
  });
});

describe("descuentos (regla 9)", () => {
  async function preparar() {
    const p = await crearProductoConPrecio("A", { precio: 1000, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    await abrirCaja(encargado.id, 0);
    return p;
  }
  const conDescuento = (usuarioId: number, rol: "VENDEDOR" | "ENCARGADO", productoId: number, pct: number, extra: object = {}) =>
    crearVenta({ usuarioId, rol, items: [{ productoId, cantidad: 1 }], descuentoGeneral: { tipo: "PORCENTAJE", valor: pct }, pagos: [{ medioPagoId: efectivo.id, monto: 1000 * (1 - pct / 100) }], ...extra });

  it("con los descuentos desactivados (como en este negocio) nadie puede aplicarlos", async () => {
    const p = await preparar();
    await expect(conDescuento(encargado.id, "ENCARGADO", p.id, 5)).rejects.toThrow(/desactivados/);
  });

  it("el vendedor puede hasta el límite; por encima necesita autorización de un encargado o administrador", async () => {
    await db.configuracion.update({ where: { id: 1 }, data: { permitirDescuentos: true, limiteDescuentoVendedor: 10 } });
    const p = await preparar();
    const ok = await conDescuento(vendedor.id, "VENDEDOR", p.id, 10);
    expect(ok.total).toBe("900.00");
    await expect(conDescuento(vendedor.id, "VENDEDOR", p.id, 20)).rejects.toMatchObject({ errores: { autorizacion: "requerida" } });
    const autorizada = await conDescuento(vendedor.id, "VENDEDOR", p.id, 20, { autorizadoPorId: encargado.id });
    expect(autorizada.total).toBe("800.00");
    expect(await db.auditoria.count({ where: { accion: "descuento_autorizado", usuarioId: encargado.id } })).toBe(1);
    // el encargado no necesita autorización
    expect((await conDescuento(encargado.id, "ENCARGADO", p.id, 30)).total).toBe("700.00");
  });
});

describe("anulaciones y devoluciones (regla 1: nada se borra)", () => {
  it("anular reintegra stock, genera el movimiento inverso en caja y conserva la venta", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    const cajaV = await abrirCaja(vendedor.id, 0);
    const cajaE = await abrirCaja(encargado.id, 0);
    const r = await crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 4 }], pagos: [{ medioPagoId: efectivo.id, monto: 150 }, { medioPagoId: transferencia.id, monto: 250 }] });
    expect(await stockDe(p.id)).toBe("6");

    await expect(anularVenta({ ventaId: r.ventaId, usuarioId: encargado.id, motivo: "" })).rejects.toThrow(/motivo/);
    await anularVenta({ ventaId: r.ventaId, usuarioId: encargado.id, motivo: "Error de carga" });

    expect(await stockDe(p.id)).toBe("10");
    const v = await db.venta.findUniqueOrThrow({ where: { id: r.ventaId } });
    expect(v.estado).toBe("ANULADA");
    expect(v.anuladaPorId).toBe(encargado.id);
    expect(await db.venta.count()).toBe(1); // sigue existiendo
    // la caja del vendedor conserva su ingreso; el reintegro sale de la caja de quien anula
    expect((await resumenCaja(cajaV.id)).esperadoEfectivo.toString()).toBe("150");
    const re = await resumenCaja(cajaE.id);
    expect(re.esperadoEfectivo.toString()).toBe("-150");
    expect(re.medios.find((m) => m.tipo === "TRANSFERENCIA")!.esperado.toString()).toBe("-250");
    expect(await db.auditoria.count({ where: { accion: "anulacion_venta" } })).toBe(1);
    await invarianteStock();

    await expect(anularVenta({ ventaId: r.ventaId, usuarioId: encargado.id, motivo: "otra vez" })).rejects.toThrow(/ya está anulada/);
  });

  it("para anular hace falta tener caja abierta", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    const r = await vender(vendedor.id, "VENDEDOR", p.id, 1, efectivo.id, 100);
    await expect(anularVenta({ ventaId: r.ventaId, usuarioId: encargado.id, motivo: "x x x" })).rejects.toThrow(/Abrí tu caja/);
  });

  it("devolución parcial: reintegra stock y dinero, no admite devolver más de lo vendido, y la anulación posterior reintegra solo el resto", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    const cajaE = await abrirCaja(encargado.id, 0);
    const r = await vender(vendedor.id, "VENDEDOR", p.id, 5, efectivo.id, 500);
    const item = await db.ventaItem.findFirstOrThrow({ where: { ventaId: r.ventaId } });

    const d = await devolverItems({ ventaId: r.ventaId, usuarioId: encargado.id, items: [{ ventaItemId: item.id, cantidad: 2 }], medioPagoId: efectivo.id, motivo: "Salió fallado" });
    expect(d.total).toBe("200.00");
    expect(await stockDe(p.id)).toBe("7");
    await expect(devolverItems({ ventaId: r.ventaId, usuarioId: encargado.id, items: [{ ventaItemId: item.id, cantidad: 4 }], medioPagoId: efectivo.id, motivo: "demasiado" })).rejects.toThrow(/más de lo vendido/);
    await expect(devolverItems({ ventaId: r.ventaId, usuarioId: encargado.id, items: [{ ventaItemId: item.id, cantidad: 1 }], medioPagoId: transferencia.id, motivo: "otro medio" })).rejects.toThrow(/no se cobró con el medio/);

    await anularVenta({ ventaId: r.ventaId, usuarioId: encargado.id, motivo: "Se arrepintió" });
    expect(await stockDe(p.id)).toBe("10"); // 7 + los 3 que faltaban, no 5
    expect((await resumenCaja(cajaE.id)).esperadoEfectivo.toString()).toBe("-500"); // 200 + 300
    await invarianteStock();
  });

  it("devolver todo lo que queda reintegra exactamente el resto (sin perder centavos por redondeo)", async () => {
    const p = await crearProductoConPrecio("A", { precio: 33.33, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    await abrirCaja(encargado.id, 0);
    const r = await vender(vendedor.id, "VENDEDOR", p.id, 3, efectivo.id, 99.99);
    const item = await db.ventaItem.findFirstOrThrow({ where: { ventaId: r.ventaId } });
    const a = await devolverItems({ ventaId: r.ventaId, usuarioId: encargado.id, items: [{ ventaItemId: item.id, cantidad: 1 }], medioPagoId: efectivo.id, motivo: "uno" });
    const b = await devolverItems({ ventaId: r.ventaId, usuarioId: encargado.id, items: [{ ventaItemId: item.id, cantidad: 2 }], medioPagoId: efectivo.id, motivo: "resto" });
    expect(D2(a.total).plus(D2(b.total)).toString()).toBe("99.99");
  });
});

const D2 = (s: string) => new (require("@prisma/client").Prisma.Decimal)(s);

describe("cierre de caja (criterio de la etapa 2)", () => {
  it("10 ventas con distintos medios, una anulada: el cierre cuadra con lo esperado y registra la diferencia", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 100 }, admin.id);
    const caja = await abrirCaja(vendedor.id, 500);
    const encargadoCaja = await abrirCaja(encargado.id, 0);
    const medios = [efectivo, transferencia, tarjeta, efectivo, transferencia, tarjeta, efectivo, transferencia, tarjeta, efectivo];
    const ventas = [];
    for (const [i, m] of medios.entries()) ventas.push(await vender(vendedor.id, "VENDEDOR", p.id, i + 1, m.id, 100 * (i + 1)));
    await anularVenta({ ventaId: ventas[3].ventaId, usuarioId: encargado.id, motivo: "Se equivocó" }); // venta 4 (400 efectivo)

    // Totales de la caja del vendedor: efectivo 100+700+1000 + 500 inicial; transf 200+500+800; tarjeta 300+600+900 (+ la venta 4 sigue contada acá)
    const r = await resumenCaja(caja.id);
    const por = (t: string) => r.medios.find((m) => m.tipo === t)!.esperado.toString();
    expect(por("EFECTIVO")).toBe(String(500 + 100 + 400 + 700 + 1000)); // incluye la venta 4: el reintegro sale de la otra caja
    expect(por("TRANSFERENCIA")).toBe("1500");
    expect(por("DEBITO")).toBe("1800");
    expect((await resumenCaja(encargadoCaja.id)).esperadoEfectivo.toString()).toBe("-400");

    const cerrada = await cerrarCaja({ cajaId: caja.id, usuarioId: vendedor.id, contadoEfectivo: 2650, observaciones: "Faltan $50" });
    expect(cerrada.esperadoEfectivo!.toString()).toBe("2700");
    expect(cerrada.diferencia!.toString()).toBe("-50");
    const aud = await db.auditoria.findFirstOrThrow({ where: { accion: "diferencia_caja" } });
    expect(aud.usuarioId).toBe(vendedor.id);
    expect(aud.valorAnterior).toMatchObject({ esperadoEfectivo: "2700.00" });
    expect(aud.valorNuevo).toMatchObject({ contadoEfectivo: "2650.00", diferencia: "-50.00" });
    // ya no se puede vender con esa caja
    await expect(vender(vendedor.id, "VENDEDOR", p.id, 1, efectivo.id, 100)).rejects.toThrow(/Abrí tu caja/);
  });

  it("si cuadra exacto no deja registro de diferencia", async () => {
    const caja = await abrirCaja(vendedor.id, 300);
    const c = await cerrarCaja({ cajaId: caja.id, usuarioId: vendedor.id, contadoEfectivo: 300 });
    expect(c.diferencia!.toString()).toBe("0");
    expect(await db.auditoria.count({ where: { accion: "diferencia_caja" } })).toBe(0);
  });
});

describe("presupuestos", () => {
  it("no mueven stock ni caja, tienen numeración propia y se convierten en venta con los precios guardados", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    const caja = await abrirCaja(vendedor.id, 0);
    const pr = await crearPresupuesto({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 3 }], clienteNombre: "Ana" });
    expect(pr.numero).toBe(1);
    expect(await stockDe(p.id)).toBe("10");
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toString()).toBe("0");

    await db.precioProducto.updateMany({ where: { productoId: p.id }, data: { precio: 500 } }); // el precio sube
    const r = await crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [], presupuestoId: pr.presupuestoId, pagos: [{ medioPagoId: efectivo.id, monto: 300 }] });
    expect(r.total).toBe("300.00"); // regla 8
    expect(r.numero).toBe(1); // las ventas tienen su propia numeración
    expect(await stockDe(p.id)).toBe("7");
    expect((await db.presupuesto.findUniqueOrThrow({ where: { id: pr.presupuestoId } })).estado).toBe("CONVERTIDO");
    await expect(crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [], presupuestoId: pr.presupuestoId, pagos: [{ medioPagoId: efectivo.id, monto: 300 }] })).rejects.toThrow(/ya no está vigente/);
    expect(await stockDe(p.id)).toBe("7");
  });

  it("un presupuesto vencido no se convierte y uno anulado tampoco", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    const vencido = await crearPresupuesto({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 1 }] });
    await db.presupuesto.update({ where: { id: vencido.presupuestoId }, data: { vencimiento: new Date(Date.now() - 1000) } });
    await expect(crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [], presupuestoId: vencido.presupuestoId, pagos: [{ medioPagoId: efectivo.id, monto: 100 }] })).rejects.toThrow(/vencido/);

    const anulado = await crearPresupuesto({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 1 }] });
    await anularPresupuesto(anulado.presupuestoId, vendedor.id);
    await expect(crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [], presupuestoId: anulado.presupuestoId, pagos: [{ medioPagoId: efectivo.id, monto: 100 }] })).rejects.toThrow(/ya no está vigente/);
    expect(await stockDe(p.id)).toBe("10");
  });

  it("si la conversión falla (sin caja), el presupuesto sigue vigente", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    const pr = await crearPresupuesto({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 1 }] });
    await expect(crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [], presupuestoId: pr.presupuestoId, pagos: [{ medioPagoId: efectivo.id, monto: 100 }] })).rejects.toThrow(/Abrí tu caja/);
    expect((await db.presupuesto.findUniqueOrThrow({ where: { id: pr.presupuestoId } })).estado).toBe("VIGENTE");
  });
});

describe("atomicidad", () => {
  it("regla 2: si algo falla en la venta, no queda stock descontado, ni caja, ni número consumido", async () => {
    const bueno = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    const sinPrecio = await db.producto.create({ data: { codigo: "S", nombre: "Sin precio" } });
    const caja = await abrirCaja(vendedor.id, 0);
    await expect(
      crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: bueno.id, cantidad: 2 }, { productoId: sinPrecio.id, cantidad: 1 }], pagos: [{ medioPagoId: efectivo.id, monto: 200 }] }),
    ).rejects.toThrow();
    expect(await stockDe(bueno.id)).toBe("10");
    expect(await db.movimientoCaja.count({ where: { cajaId: caja.id } })).toBe(0);
    const ok = await vender(vendedor.id, "VENDEDOR", bueno.id, 1, efectivo.id, 100);
    expect(ok.numero).toBe(1);
  });
});

void moverStock;
