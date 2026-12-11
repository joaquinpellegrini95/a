import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { abrirCaja, resumenCaja } from "@/lib/caja";
import { anularVenta, crearVenta, devolverItems } from "@/lib/ventas";
import { anularPagoCliente, anularPagoProveedor, pagarProveedor, registrarPagoCliente } from "@/lib/pagos-cuenta";
import { anularCompra, crearCompra } from "@/lib/compras";
import { ajustarStock } from "@/lib/ajustes-stock";
import { aplicarAumento, calcularAumento } from "@/lib/precios-masivos";
import { fechaDeudaMasAntigua } from "@/lib/cuenta-corriente";
import { D } from "@/lib/dinero";
import { crearProductoConPrecio, crearUsuario, medio, reiniciarBase } from "./helpers";

let admin: { id: number };
let vendedor: { id: number };
let efectivo: { id: number };
let transferencia: { id: number };
let cuenta: { id: number };
let cliente: { id: number };

beforeEach(async () => {
  admin = (await reiniciarBase()).admin;
  vendedor = await crearUsuario("vendedor", "VENDEDOR");
  efectivo = await medio("EFECTIVO");
  transferencia = await medio("TRANSFERENCIA");
  cuenta = await medio("CUENTA_CORRIENTE");
  cliente = await db.cliente.create({ data: { nombre: "Doña Rosa" } });
});

async function saldoCliente(id = cliente.id) {
  return (await db.cliente.findUniqueOrThrow({ where: { id } })).saldo.toFixed(2);
}
async function invarianteCuentas() {
  for (const c of await db.cliente.findMany()) {
    const s = await db.cuentaCorrienteCliente.aggregate({ where: { clienteId: c.id }, _sum: { monto: true } });
    expect(c.saldo.toFixed(2), `saldo de ${c.nombre}`).toBe(D(s._sum.monto ?? 0).toFixed(2));
  }
  for (const p of await db.proveedor.findMany()) {
    const s = await db.cuentaCorrienteProveedor.aggregate({ where: { proveedorId: p.id }, _sum: { monto: true } });
    expect(p.saldo.toFixed(2), `saldo de ${p.razonSocial}`).toBe(D(s._sum.monto ?? 0).toFixed(2));
  }
}

describe("clientes y cuenta corriente", () => {
  it("una venta a cuenta suma deuda, no entra plata a la caja y un pago deja el saldo correcto", async () => {
    const p = await crearProductoConPrecio("A", { precio: 1000, stock: 10 }, admin.id);
    const caja = await abrirCaja(vendedor.id, 0);
    await crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", clienteId: cliente.id, items: [{ productoId: p.id, cantidad: 3 }], pagos: [{ medioPagoId: cuenta.id, monto: 3000 }] });
    expect(await saldoCliente()).toBe("3000.00");
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toFixed(2)).toBe("0.00");
    expect(await db.movimientoCaja.count({ where: { cajaId: caja.id } })).toBe(0);

    await registrarPagoCliente({ clienteId: cliente.id, medioPagoId: efectivo.id, monto: 1200, usuarioId: vendedor.id });
    expect(await saldoCliente()).toBe("1800.00");
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toFixed(2)).toBe("1200.00"); // el pago entra a la caja abierta
    const movs = await db.cuentaCorrienteCliente.findMany({ where: { clienteId: cliente.id }, orderBy: { id: "asc" } });
    expect(movs.map((m) => m.saldo.toFixed(2))).toEqual(["3000.00", "1800.00"]);
    await invarianteCuentas();
  });

  it("regla 10: la venta a cuenta necesita un cliente registrado", async () => {
    const p = await crearProductoConPrecio("A", { precio: 100, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    await expect(crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 1 }], pagos: [{ medioPagoId: cuenta.id, monto: 100 }] })).rejects.toThrow(/cliente registrado/);
    expect(await db.venta.count()).toBe(0);
  });

  it("venta mixta: parte en efectivo y parte a cuenta", async () => {
    const p = await crearProductoConPrecio("A", { precio: 1000, stock: 10 }, admin.id);
    const caja = await abrirCaja(vendedor.id, 0);
    await crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", clienteId: cliente.id, items: [{ productoId: p.id, cantidad: 2 }], pagos: [{ medioPagoId: efectivo.id, monto: 500 }, { medioPagoId: cuenta.id, monto: 1500 }] });
    expect(await saldoCliente()).toBe("1500.00");
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toFixed(2)).toBe("500.00");
  });

  it("regla 10: respeta el límite de crédito; solo con autorización de un encargado se supera", async () => {
    const p = await crearProductoConPrecio("A", { precio: 1000, stock: 20 }, admin.id);
    await db.cliente.update({ where: { id: cliente.id }, data: { limiteCredito: 2500 } });
    await abrirCaja(vendedor.id, 0);
    const vender = (cant: number, extra: object = {}) => crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", clienteId: cliente.id, items: [{ productoId: p.id, cantidad: cant }], pagos: [{ medioPagoId: cuenta.id, monto: cant * 1000 }], ...extra });
    await vender(2); // 2000 de 2500
    await expect(vender(1)).rejects.toMatchObject({ errores: { autorizacion: "requerida" } }); // 3000 > 2500
    expect(await saldoCliente()).toBe("2000.00");
    await vender(1, { autorizadoPorId: admin.id });
    expect(await saldoCliente()).toBe("3000.00");
    expect(await db.auditoria.count({ where: { accion: "limite_credito_autorizado" } })).toBe(1);
  });

  it("el límite de crédito se respeta aunque dos ventas se hagan al mismo tiempo", async () => {
    const p = await crearProductoConPrecio("A", { precio: 1000, stock: 50 }, admin.id);
    await db.cliente.update({ where: { id: cliente.id }, data: { limiteCredito: 5000 } });
    const otro = await crearUsuario("otro", "VENDEDOR");
    await abrirCaja(vendedor.id, 0);
    await abrirCaja(otro.id, 0);
    const intentos = [vendedor.id, otro.id, vendedor.id, otro.id, vendedor.id, otro.id].map((uid) =>
      crearVenta({ usuarioId: uid, rol: "VENDEDOR", clienteId: cliente.id, items: [{ productoId: p.id, cantidad: 2 }], pagos: [{ medioPagoId: cuenta.id, monto: 2000 }] }).then(() => "ok", () => "no"),
    );
    const res = await Promise.all(intentos);
    expect(res.filter((r) => r === "ok").length).toBe(2); // 2 × 2000 = 4000; la tercera pasaría los 5000
    expect(Number(await saldoCliente())).toBeLessThanOrEqual(5000);
    await invarianteCuentas();
  });

  it("anular una venta a cuenta devuelve el stock y baja la deuda; devolución parcial a cuenta también", async () => {
    const p = await crearProductoConPrecio("A", { precio: 1000, stock: 10 }, admin.id);
    await abrirCaja(vendedor.id, 0);
    await abrirCaja(admin.id, 0);
    const v1 = await crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", clienteId: cliente.id, items: [{ productoId: p.id, cantidad: 4 }], pagos: [{ medioPagoId: cuenta.id, monto: 4000 }] });
    const item = await db.ventaItem.findFirstOrThrow({ where: { ventaId: v1.ventaId } });
    await devolverItems({ ventaId: v1.ventaId, usuarioId: admin.id, medioPagoId: cuenta.id, motivo: "No le gustó", items: [{ ventaItemId: item.id, cantidad: 1 }] });
    expect(await saldoCliente()).toBe("3000.00");
    await anularVenta({ ventaId: v1.ventaId, usuarioId: admin.id, motivo: "Error" });
    expect(await saldoCliente()).toBe("0.00");
    expect((await db.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe("10");
    await invarianteCuentas();
  });

  it("regla 1: el pago de un cliente se anula con un movimiento inverso, nunca se borra", async () => {
    await abrirCaja(vendedor.id, 0);
    await db.cliente.update({ where: { id: cliente.id }, data: { saldo: 1000 } });
    await db.cuentaCorrienteCliente.create({ data: { clienteId: cliente.id, tipo: "CARGO", monto: 1000, saldo: 1000, usuarioId: admin.id } });
    const pago = await registrarPagoCliente({ clienteId: cliente.id, medioPagoId: transferencia.id, monto: 400, usuarioId: vendedor.id });
    expect(await saldoCliente()).toBe("600.00");
    await expect(anularPagoCliente({ pagoId: pago.id, usuarioId: vendedor.id, motivo: "Se cargó mal" })).resolves.toBeUndefined();
    expect(await saldoCliente()).toBe("1000.00");
    await expect(anularPagoCliente({ pagoId: pago.id, usuarioId: vendedor.id, motivo: "otra vez" })).rejects.toThrow(/ya está anulado/);
    expect(await db.pagoCliente.count()).toBe(1);
    await invarianteCuentas();
  });

  it("un cobro necesita caja abierta y un monto positivo", async () => {
    await expect(registrarPagoCliente({ clienteId: cliente.id, medioPagoId: efectivo.id, monto: 100, usuarioId: vendedor.id })).rejects.toThrow(/Abrí tu caja/);
    await abrirCaja(vendedor.id, 0);
    await expect(registrarPagoCliente({ clienteId: cliente.id, medioPagoId: efectivo.id, monto: 0, usuarioId: vendedor.id })).rejects.toThrow(/mayor a cero/);
    await expect(registrarPagoCliente({ clienteId: cliente.id, medioPagoId: cuenta.id, monto: 10, usuarioId: vendedor.id })).rejects.toThrow(/cuenta corriente/i);
  });

  it("la antigüedad de la deuda sale de los cargos más viejos que todavía no están cubiertos", () => {
    const f = (d: string) => new Date(`${d}T12:00:00Z`);
    const cargos = [{ monto: D(500), creadoEn: f("2026-01-01") }, { monto: D(300), creadoEn: f("2026-02-01") }, { monto: D(200), creadoEn: f("2026-03-01") }];
    expect(fechaDeudaMasAntigua(0, cargos)).toBeNull();
    expect(fechaDeudaMasAntigua(200, cargos)).toEqual(f("2026-03-01")); // solo debe lo de marzo
    expect(fechaDeudaMasAntigua(500, cargos)).toEqual(f("2026-02-01"));
    expect(fechaDeudaMasAntigua(600, cargos)).toEqual(f("2026-01-01")); // cubre marzo, febrero y parte de enero
    expect(fechaDeudaMasAntigua(1000, cargos)).toEqual(f("2026-01-01"));
  });
});

describe("compras y proveedores", () => {
  let proveedor: { id: number };
  beforeEach(async () => {
    proveedor = await db.proveedor.create({ data: { razonSocial: "Mayorista SA" } });
  });
  const comprar = (extra: object = {}, items?: { productoId: number; cantidad: number; costoUnitario: number }[]) =>
    crearCompra({ usuarioId: admin.id, proveedorId: proveedor.id, fecha: new Date(), items: items ?? [], actualizarCostos: false, ...extra });

  it("una compra suma stock, actualiza el costo y deja la deuda con el proveedor", async () => {
    const p = await crearProductoConPrecio("A", { costo: 100, precio: 200, stock: 5 }, admin.id);
    const r = await comprar({ actualizarCostos: true, tipoComprobante: "Factura A", numeroComprobante: "0001-123" }, [{ productoId: p.id, cantidad: 10, costoUnitario: 120 }]);
    expect(r.numero).toBe(1);
    const prod = await db.producto.findUniqueOrThrow({ where: { id: p.id } });
    expect(prod.stockActual.toString()).toBe("15");
    expect(prod.costo.toFixed(2)).toBe("120.00");
    expect((await db.proveedor.findUniqueOrThrow({ where: { id: proveedor.id } })).saldo.toFixed(2)).toBe("1200.00");
    expect(await db.movimientoStock.count({ where: { productoId: p.id, tipo: "COMPRA" } })).toBe(1);
    expect(await db.auditoria.count({ where: { accion: "cambio_costo" } })).toBe(1);
    await invarianteCuentas();
  });

  it("sin marcar «actualizar costos», el costo no cambia", async () => {
    const p = await crearProductoConPrecio("A", { costo: 100, precio: 200 }, admin.id);
    await comprar({}, [{ productoId: p.id, cantidad: 1, costoUnitario: 150 }]);
    expect((await db.producto.findUniqueOrThrow({ where: { id: p.id } })).costo.toFixed(2)).toBe("100.00");
  });

  it("regla 11: la numeración de compras es correlativa y sin saltos, aunque falle una", async () => {
    const p = await crearProductoConPrecio("A", { precio: 10 }, admin.id);
    await comprar({}, [{ productoId: p.id, cantidad: 1, costoUnitario: 5 }]);
    await expect(comprar({}, [{ productoId: p.id, cantidad: 0, costoUnitario: 5 }])).rejects.toThrow();
    await expect(comprar({ proveedorId: 9999 }, [{ productoId: p.id, cantidad: 1, costoUnitario: 5 }])).rejects.toThrow();
    const r = await comprar({}, [{ productoId: p.id, cantidad: 1, costoUnitario: 5 }]);
    expect(r.numero).toBe(2);
  });

  it("pagar en efectivo saca plata de la caja abierta; por transferencia no toca la caja", async () => {
    const p = await crearProductoConPrecio("A", { precio: 10 }, admin.id);
    await comprar({}, [{ productoId: p.id, cantidad: 10, costoUnitario: 100 }]); // debe 1000
    await expect(pagarProveedor({ proveedorId: proveedor.id, medioPagoId: efectivo.id, monto: 300, usuarioId: admin.id })).rejects.toThrow(/Abrí tu caja/);
    const caja = await abrirCaja(admin.id, 1000);
    const pago = await pagarProveedor({ proveedorId: proveedor.id, medioPagoId: efectivo.id, monto: 300, usuarioId: admin.id });
    await pagarProveedor({ proveedorId: proveedor.id, medioPagoId: transferencia.id, monto: 200, usuarioId: admin.id });
    expect((await db.proveedor.findUniqueOrThrow({ where: { id: proveedor.id } })).saldo.toFixed(2)).toBe("500.00");
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toFixed(2)).toBe("700.00");
    expect(await db.movimientoCaja.count({ where: { cajaId: caja.id } })).toBe(1);
    await anularPagoProveedor({ pagoId: pago.id, usuarioId: admin.id, motivo: "Duplicado" });
    expect((await resumenCaja(caja.id)).esperadoEfectivo.toFixed(2)).toBe("1000.00");
    expect((await db.proveedor.findUniqueOrThrow({ where: { id: proveedor.id } })).saldo.toFixed(2)).toBe("800.00");
    await invarianteCuentas();
  });

  it("pago al cargar la compra", async () => {
    const p = await crearProductoConPrecio("A", { precio: 10 }, admin.id);
    await abrirCaja(admin.id, 0);
    await comprar({ pago: { medioPagoId: transferencia.id, monto: 1000 } }, [{ productoId: p.id, cantidad: 10, costoUnitario: 100 }]);
    expect((await db.proveedor.findUniqueOrThrow({ where: { id: proveedor.id } })).saldo.toFixed(2)).toBe("0.00");
    expect(await db.pagoProveedor.count()).toBe(1);
  });

  it("regla 1: anular una compra saca el stock y baja la deuda; no se puede si ya se vendió", async () => {
    const p = await crearProductoConPrecio("A", { precio: 200 }, admin.id);
    const c1 = await comprar({}, [{ productoId: p.id, cantidad: 5, costoUnitario: 100 }]);
    await anularCompra({ compraId: c1.compraId, usuarioId: admin.id, motivo: "Carga duplicada" });
    expect((await db.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe("0");
    expect((await db.proveedor.findUniqueOrThrow({ where: { id: proveedor.id } })).saldo.toFixed(2)).toBe("0.00");
    await expect(anularCompra({ compraId: c1.compraId, usuarioId: admin.id, motivo: "otra" })).rejects.toThrow(/ya está anulada/);

    const c2 = await comprar({}, [{ productoId: p.id, cantidad: 5, costoUnitario: 100 }]);
    await abrirCaja(vendedor.id, 0);
    await crearVenta({ usuarioId: vendedor.id, rol: "VENDEDOR", items: [{ productoId: p.id, cantidad: 3 }], pagos: [{ medioPagoId: efectivo.id, monto: 600 }] });
    await expect(anularCompra({ compraId: c2.compraId, usuarioId: admin.id, motivo: "Tarde" })).rejects.toThrow(/ya se vendió/);
    expect((await db.compra.findUniqueOrThrow({ where: { id: c2.compraId } })).estado).toBe("CONFIRMADA"); // se revirtió todo
    expect((await db.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe("2");
    await invarianteCuentas();
  });
});

describe("ajustes de stock", () => {
  it("el motivo es obligatorio y el ajuste deja movimiento y auditoría con valor anterior y nuevo", async () => {
    const p = await crearProductoConPrecio("A", { precio: 10, stock: 10 }, admin.id);
    await expect(ajustarStock({ productoId: p.id, modo: "RESTAR", cantidad: 2, motivo: "", usuarioId: admin.id })).rejects.toThrow(/motivo/);
    await expect(ajustarStock({ productoId: p.id, modo: "RESTAR", cantidad: 2, motivo: "Otro", usuarioId: admin.id })).rejects.toThrow(/detalle/);
    await ajustarStock({ productoId: p.id, modo: "RESTAR", cantidad: 2, motivo: "Rotura", detalle: "Se cayó la caja", usuarioId: admin.id });
    const mov = await db.movimientoStock.findFirstOrThrow({ where: { productoId: p.id, tipo: "AJUSTE" } });
    expect(mov.cantidad.toString()).toBe("-2");
    expect(mov.saldo.toString()).toBe("8");
    expect(mov.motivo).toContain("Rotura");
    const aud = await db.auditoria.findFirstOrThrow({ where: { accion: "ajuste_stock" } });
    expect(aud.valorAnterior).toMatchObject({ stock: "10" });
    expect(aud.valorNuevo).toMatchObject({ stock: "8" });
  });

  it("en un conteo de inventario se carga lo contado y el sistema calcula la diferencia", async () => {
    const p = await crearProductoConPrecio("A", { precio: 10, stock: 10 }, admin.id);
    const r = await ajustarStock({ productoId: p.id, modo: "FIJAR", cantidad: 7, motivo: "Conteo de inventario", usuarioId: admin.id });
    expect(r.delta).toBe("-3");
    expect((await db.producto.findUniqueOrThrow({ where: { id: p.id } })).stockActual.toString()).toBe("7");
    await expect(ajustarStock({ productoId: p.id, modo: "FIJAR", cantidad: 7, motivo: "Conteo de inventario", usuarioId: admin.id })).rejects.toThrow(/nada que ajustar/);
  });

  it("los productos por unidad no admiten cantidades con decimales", async () => {
    const p = await crearProductoConPrecio("A", { precio: 10, stock: 10 }, admin.id);
    await expect(ajustarStock({ productoId: p.id, modo: "SUMAR", cantidad: 1.5, motivo: "Rotura", usuarioId: admin.id })).rejects.toThrow(/entera/);
  });
});

describe("actualización masiva de precios", () => {
  it("la vista previa no guarda nada y la confirmación aplica el aumento solo a los productos filtrados", async () => {
    const cat = await db.categoria.create({ data: { nombre: "Almacén" } });
    const a = await crearProductoConPrecio("A", { costo: 100, precio: 150 }, admin.id);
    const b = await crearProductoConPrecio("B", { costo: 200, precio: 300 }, admin.id);
    await db.producto.update({ where: { id: a.id }, data: { categoriaId: cat.id } });
    const filas = await calcularAumento({ filtro: { categoriaId: cat.id }, porcentaje: 10, objetivo: "PRECIO" });
    expect(filas).toHaveLength(1);
    expect(filas[0].precioDespues?.toFixed(2)).toBe("165.00");
    const general = await db.listaPrecio.findFirstOrThrow({ where: { esGeneral: true } });
    const precio = (id: number) => db.precioProducto.findUniqueOrThrow({ where: { productoId_listaId: { productoId: id, listaId: general.id } } }).then((x) => x.precio.toFixed(2));
    expect(await precio(a.id)).toBe("150.00"); // la vista previa no cambió nada
    await aplicarAumento({ filtro: { categoriaId: cat.id }, porcentaje: 10, objetivo: "PRECIO", usuarioId: admin.id });
    expect(await precio(a.id)).toBe("165.00");
    expect(await precio(b.id)).toBe("300.00");
    expect(await db.auditoria.count({ where: { accion: "cambio_precio" } })).toBe(1);
  });

  it("se puede redondear al múltiplo, bajar precios y tocar el costo", async () => {
    const a = await crearProductoConPrecio("A", { costo: 100, precio: 1234 }, admin.id);
    const [f] = await calcularAumento({ filtro: {}, porcentaje: 10, objetivo: "AMBOS", multiploRedondeo: 10 });
    expect(f.precioDespues?.toFixed(2)).toBe("1360.00"); // 1357,40 → 1360
    expect(f.costoDespues.toFixed(2)).toBe("110.00");
    await aplicarAumento({ filtro: {}, porcentaje: -50, objetivo: "COSTO", usuarioId: admin.id });
    expect((await db.producto.findUniqueOrThrow({ where: { id: a.id } })).costo.toFixed(2)).toBe("50.00");
    await expect(calcularAumento({ filtro: {}, porcentaje: 0, objetivo: "PRECIO" })).rejects.toThrow(/distinto de cero/);
    await expect(calcularAumento({ filtro: {}, porcentaje: -100, objetivo: "PRECIO" })).rejects.toThrow();
  });
});
