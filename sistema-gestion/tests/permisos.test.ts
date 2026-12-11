import { describe, expect, it } from "vitest";
import { ACCIONES, alcanceReportes, puede, type Accion } from "@/lib/permisos";

// Tabla del documento de especificación ("Usuarios y permisos"): [Administrador, Encargado, Vendedor]
const ESPERADO: Record<Accion, [boolean, boolean, boolean]> = {
  vender: [true, true, true],
  abrirCerrarCaja: [true, true, true],
  verCostos: [true, true, false],
  anularVentas: [true, true, false],
  descuentoMayorLimite: [true, true, false],
  cargarComprasAjustarStock: [true, true, false],
  editarProductos: [true, true, false],
  registrarPagosClientes: [true, true, true],
  verReportes: [true, true, true],
  gestionarUsuariosYConfiguracion: [true, false, false],
};

describe("matriz de permisos", () => {
  it("cubre todas las acciones", () => {
    expect(Object.keys(ESPERADO).sort()).toEqual([...ACCIONES].sort());
  });
  for (const accion of ACCIONES) {
    it(accion, () => {
      const [a, e, v] = ESPERADO[accion];
      expect(puede("ADMINISTRADOR", accion)).toBe(a);
      expect(puede("ENCARGADO", accion)).toBe(e);
      expect(puede("VENDEDOR", accion)).toBe(v);
    });
  }
  it("el vendedor solo ve sus ventas del día en reportes", () => {
    expect(alcanceReportes("VENDEDOR")).toBe("propias_del_dia");
    expect(alcanceReportes("ENCARGADO")).toBe("todo");
    expect(alcanceReportes("ADMINISTRADOR")).toBe("todo");
  });
});
