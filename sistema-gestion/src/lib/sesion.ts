import "server-only";
import { redirect } from "next/navigation";
import type { Rol, Usuario } from "@prisma/client";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { puede, type Accion } from "@/lib/permisos";

export type UsuarioActual = Pick<Usuario, "id" | "nombre" | "usuario" | "rol">;

export class ErrorPermiso extends Error {
  constructor(mensaje = "No tenés permiso para hacer esto.") {
    super(mensaje);
  }
}

/**
 * Usuario de la sesión, leído de la base en cada request: si lo desactivan o le
 * cambian el rol, el cambio rige de inmediato (no hay que esperar a que venza la sesión).
 */
export async function usuarioActual(): Promise<UsuarioActual | null> {
  const sesion = await auth();
  const id = Number(sesion?.user?.id);
  if (!id) return null;
  const u = await db.usuario.findUnique({
    where: { id },
    select: { id: true, nombre: true, usuario: true, rol: true, activo: true },
  });
  if (!u || !u.activo) return null;
  return { id: u.id, nombre: u.nombre, usuario: u.usuario, rol: u.rol };
}

/** Para páginas: redirige al login si no hay sesión. */
export async function requerirUsuario(): Promise<UsuarioActual> {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  return u;
}

/** Para páginas: redirige al inicio si el rol no tiene el permiso. */
export async function requerirPermisoPagina(accion: Accion): Promise<UsuarioActual> {
  const u = await requerirUsuario();
  if (!puede(u.rol, accion)) redirect("/?sin_permiso=1");
  return u;
}

/** Para acciones de servidor: lanza ErrorPermiso si no corresponde. */
export async function requerirPermiso(accion: Accion): Promise<UsuarioActual> {
  const u = await usuarioActual();
  if (!u) throw new ErrorPermiso("Tu sesión venció. Volvé a ingresar.");
  if (!puede(u.rol, accion)) throw new ErrorPermiso();
  return u;
}

export type { Rol };
