import { describe, expect, it } from "vitest";
import { D, formatoARS, formatoCantidad, formatoNumero, margenDePrecio, parsearNumero, precioPorMargen, redondear2, redondearAlMultiplo } from "@/lib/dinero";

describe("formato de montos", () => {
  it("usa $ 1.234,56", () => {
    expect(formatoARS("1234.56")).toBe("$ 1.234,56");
    expect(formatoARS(0)).toBe("$ 0,00");
    expect(formatoARS("1234567.5")).toBe("$ 1.234.567,50");
    expect(formatoARS("-1500")).toBe("-$ 1.500,00");
  });
  it("no pierde precisión con montos grandes", () => {
    expect(formatoNumero("99999999999.99")).toBe("99.999.999.999,99");
  });
  it("formatea cantidades sin ceros sobrantes", () => {
    expect(formatoCantidad("2.000")).toBe("2");
    expect(formatoCantidad("0.500")).toBe("0,5");
    expect(formatoCantidad("-1.250")).toBe("-1,25");
    expect(formatoCantidad("1500")).toBe("1.500");
  });
});

describe("redondeo", () => {
  it("redondea a 2 decimales con mitad hacia arriba", () => {
    expect(redondear2("2.675").toString()).toBe("2.68");
    expect(redondear2("1.005").toString()).toBe("1.01");
    expect(redondear2("0.1").plus(redondear2("0.2")).toString()).toBe("0.3"); // sin errores de punto flotante
  });
  it("redondea al múltiplo configurado", () => {
    expect(redondearAlMultiplo("1234", 10).toString()).toBe("1230");
    expect(redondearAlMultiplo("1235", 10).toString()).toBe("1240");
    expect(redondearAlMultiplo("1234.56", 0).toString()).toBe("1234.56");
  });
});

describe("precios por margen", () => {
  it("costo + margen %, redondeado a 2 decimales", () => {
    expect(precioPorMargen("1000", "40").toString()).toBe("1400");
    expect(precioPorMargen("333.33", "30").toString()).toBe("433.33");
    expect(precioPorMargen("0", "40").toString()).toBe("0");
  });
  it("calcula el margen que representa un precio", () => {
    expect(margenDePrecio("1000", "1400")?.toString()).toBe("40");
    expect(margenDePrecio("0", "100")).toBeNull();
  });
});

describe("parsearNumero (formatos argentinos)", () => {
  const casos: [unknown, string | null][] = [
    ["1.234,56", "1234.56"],
    ["1234,56", "1234.56"],
    ["1234.56", "1234.56"],
    ["$ 1.234,56", "1234.56"],
    ["1.500", "1500"], // punto + 3 dígitos = miles
    ["1.5", "1.5"],
    ["12,5%", "12.5"],
    ["1.234.567", "1234567"],
    ["1,234.56", "1234.56"],
    ["-10", "-10"],
    [1500.5, "1500.5"],
    ["", null],
    ["abc", null],
    ["1,2,3", null],
    [null, null],
  ];
  it.each(casos)("%j -> %s", (entrada, esperado) => {
    const r = parsearNumero(entrada);
    expect(r === null ? null : r.toString()).toBe(esperado);
  });
  it("D() tolera vacíos", () => {
    expect(D(null).toString()).toBe("0");
    expect(D("").toString()).toBe("0");
  });
});
