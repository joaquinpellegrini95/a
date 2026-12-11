import { describe, expect, it } from "vitest";
import { calcularBase, calcularCobro, ErrorCalculo, montoDescuento, redondeoEfectivo } from "@/lib/venta-calculo";

describe("totales de la venta", () => {
  it("redondea cada línea a 2 decimales y suma", () => {
    const t = calcularBase([
      { cantidad: "0.333", precioUnitario: "10.00" }, // 3,33
      { cantidad: "2", precioUnitario: "1234.55" }, // 2469,10
    ]);
    expect(t.lineas.map((l) => l.neto.toString())).toEqual(["3.33", "2469.1"]);
    expect(t.totalBase.toString()).toBe("2472.43");
  });

  it("aplica descuento de línea en % o en $", () => {
    const t = calcularBase([
      { cantidad: 2, precioUnitario: 1000, descuentoLinea: { tipo: "PORCENTAJE", valor: 10 } },
      { cantidad: 1, precioUnitario: 500, descuentoLinea: { tipo: "MONTO", valor: 50 } },
    ]);
    expect(t.lineas.map((l) => l.neto.toString())).toEqual(["1800", "450"]);
    expect(t.subtotal.toString()).toBe("2250");
  });

  it("reparte el descuento general entre las líneas sin perder centavos", () => {
    const t = calcularBase([{ cantidad: 1, precioUnitario: 100 }, { cantidad: 1, precioUnitario: 100 }, { cantidad: 1, precioUnitario: 100 }], { tipo: "MONTO", valor: 10 });
    expect(t.descuentoGeneral.toString()).toBe("10");
    expect(t.lineas.reduce((a, l) => a.plus(l.descuentoGeneral), calcularBase([]).subtotal).toString()).toBe("10"); // 3,33 + 3,33 + 3,34
    expect(t.lineas.reduce((a, l) => a.plus(l.neto), calcularBase([]).subtotal).toString()).toBe("290");
    expect(t.totalBase.toString()).toBe("290");
  });

  it("el descuento nunca supera el importe", () => {
    expect(montoDescuento(100, { tipo: "MONTO", valor: 500 }).toString()).toBe("100");
    expect(montoDescuento(100, { tipo: "PORCENTAJE", valor: 150 }).toString()).toBe("100");
    expect(montoDescuento(100, { tipo: "MONTO", valor: -5 }).toString()).toBe("0");
  });
});

describe("cobro", () => {
  const efectivo = { medioPagoId: 1, tipo: "EFECTIVO" as const, recargoPorcentaje: 0 };
  const tarjeta = { medioPagoId: 2, tipo: "CREDITO" as const, recargoPorcentaje: 10 };
  const transf = { medioPagoId: 3, tipo: "TRANSFERENCIA" as const, recargoPorcentaje: 0 };

  it("la suma de los pagos debe ser igual al total (regla 3)", () => {
    expect(() => calcularCobro(1000, [{ ...efectivo, monto: 900 }])).toThrow(/no cubren/);
    expect(() => calcularCobro(1000, [{ ...efectivo, monto: 600 }, { ...transf, monto: 600 }])).toThrow(/superan/);
    expect(calcularCobro(1000, [{ ...efectivo, monto: 600 }, { ...transf, monto: 400 }]).total.toString()).toBe("1000");
  });

  it("si se entrega de más en efectivo, la diferencia es vuelto y no es parte del monto", () => {
    const r = calcularCobro(1000, [{ ...efectivo, monto: 1000, entregado: 2000 }]);
    expect(r.pagos[0].monto.toString()).toBe("1000");
    expect(r.pagos[0].vuelto.toString()).toBe("1000");
    expect(() => calcularCobro(1000, [{ ...efectivo, monto: 1000, entregado: 900 }])).toThrow(ErrorCalculo);
  });

  it("aplica el recargo del medio de pago solo a la parte que se paga con ese medio", () => {
    const r = calcularCobro(1000, [{ ...efectivo, monto: 500 }, { ...tarjeta, monto: 500 }]);
    expect(r.recargo.toString()).toBe("50");
    expect(r.total.toString()).toBe("1050");
    expect(r.pagos.map((p) => p.monto.toString())).toEqual(["500", "550"]);
  });

  it("redondea el total solo si todo se paga en efectivo y hay múltiplo configurado (regla 13)", () => {
    expect(redondeoEfectivo("1234", ["EFECTIVO"], 10).toString()).toBe("-4");
    expect(redondeoEfectivo("1235", ["EFECTIVO"], 10).toString()).toBe("5");
    expect(redondeoEfectivo("1234", ["EFECTIVO", "DEBITO"], 10).toString()).toBe("0");
    expect(redondeoEfectivo("1234", ["EFECTIVO"], 0).toString()).toBe("0");
    const r = calcularCobro("1234", [{ ...efectivo, monto: 1230 }], 10);
    expect(r.total.toString()).toBe("1230");
    expect(r.redondeo.toString()).toBe("-4");
  });

  it("exige al menos un pago con monto positivo", () => {
    expect(() => calcularCobro(1000, [])).toThrow(/medio de pago/);
    expect(() => calcularCobro(1000, [{ ...efectivo, monto: 0 }])).toThrow(/mayores a cero/);
  });
});
