import type { Rol } from "@prisma/client";

/** Matriz de permisos del documento de especificación ("Usuarios y permisos"). */
export const ACCIONES = [
  "vender",
  "abrirCerrarCaja",
  "verCostos",
  "anularVentas",
  "descuentoMayorLimite",
  "cargarComprasAjustarStock",
  "editarProductos",
  "registrarPagosClientes",
  "verReportes",
  "gestionarUsuariosYConfiguracion",
] as const;

export type Accion = (typeof ACCIONES)[number];

const SOLO_GESTION: Rol[] = ["ADMINISTRADOR", "ENCARGADO"];

const MATRIZ: Record<Accion, Rol[]> = {
  vender: ["ADMINISTRADOR", "ENCARGADO", "VENDEDOR"],
  abrirCerrarCaja: ["ADMINISTRADOR", "ENCARGADO", "VENDEDOR"],
  verCostos: SOLO_GESTION,
  anularVentas: SOLO_GESTION,
  descuentoMayorLimite: SOLO_GESTION,
  cargarComprasAjustarStock: SOLO_GESTION,
  editarProductos: SOLO_GESTION,
  registrarPagosClientes: ["ADMINISTRADOR", "ENCARGADO", "VENDEDOR"],
  // Los vendedores ven reportes, pero solo sus ventas del día (ver alcanceReportes).
  verReportes: ["ADMINISTRADOR", "ENCARGADO", "VENDEDOR"],
  gestionarUsuariosYConfiguracion: ["ADMINISTRADOR"],
};

export function puede(rol: Rol, accion: Accion): boolean {
  return MATRIZ[accion].includes(rol);
}

/** Vendedor: solo sus ventas del día. Resto: todo. */
export function alcanceReportes(rol: Rol): "todo" | "propias_del_dia" {
  return rol === "VENDEDOR" ? "propias_del_dia" : "todo";
}

export const ETIQUETA_ROL: Record<Rol, string> = {
  ADMINISTRADOR: "Administrador",
  ENCARGADO: "Encargado",
  VENDEDOR: "Vendedor",
};
