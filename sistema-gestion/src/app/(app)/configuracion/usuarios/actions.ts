"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requerirPermiso, usuarioActual } from "@/lib/sesion";
import { ErrorNegocio, marcado, protegido, texto, type EstadoForm } from "@/lib/acciones";
import { registrarAuditoria } from "@/lib/auditoria";

const rol = z.enum(["ADMINISTRADOR", "ENCARGADO", "VENDEDOR"], { message: "Elegí un rol." });
const password = z.string().min(8, "Mínimo 8 caracteres.").max(100);

const esquemaNuevo = z.object({
  nombre: z.string().min(2, "Ingresá el nombre."),
  usuario: z
    .string()
    .min(3, "Mínimo 3 caracteres.")
    .regex(/^[a-z0-9._-]+$/, "Solo letras minúsculas, números, punto, guion y guion bajo."),
  email: z.string().email("Email inválido.").or(z.literal("")),
  rol,
  password,
});

export async function crearUsuario(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const admin = await requerirPermiso("gestionarUsuariosYConfiguracion");
    const d = esquemaNuevo.parse({
      nombre: texto(fd, "nombre"),
      usuario: texto(fd, "usuario").toLowerCase(),
      email: texto(fd, "email"),
      rol: texto(fd, "rol"),
      password: String(fd.get("password") ?? ""),
    });
    const existe = await db.usuario.findUnique({ where: { usuario: d.usuario } });
    if (existe) throw new ErrorNegocio("Ese nombre de usuario ya existe.", { usuario: "Ya existe." });
    const creado = await db.usuario.create({
      data: {
        nombre: d.nombre,
        usuario: d.usuario,
        email: d.email || null,
        rol: d.rol,
        passwordHash: await bcrypt.hash(d.password, 10),
      },
    });
    await registrarAuditoria({ usuarioId: admin.id, accion: "usuario_creado", entidad: "usuario", entidadId: creado.id, nuevo: { usuario: d.usuario, rol: d.rol } });
    revalidatePath("/configuracion/usuarios");
    return { ok: true, mensaje: `Usuario "${d.usuario}" creado.` };
  });
}

const esquemaEdicion = z.object({
  id: z.coerce.number().int(),
  nombre: z.string().min(2, "Ingresá el nombre."),
  email: z.string().email("Email inválido.").or(z.literal("")),
  rol,
});

async function otrosAdminsActivos(excluirId: number) {
  return db.usuario.count({ where: { rol: "ADMINISTRADOR", activo: true, id: { not: excluirId } } });
}

export async function editarUsuario(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const admin = await requerirPermiso("gestionarUsuariosYConfiguracion");
    const d = esquemaEdicion.parse({
      id: texto(fd, "id"),
      nombre: texto(fd, "nombre"),
      email: texto(fd, "email"),
      rol: texto(fd, "rol"),
    });
    const activo = marcado(fd, "activo");
    const previo = await db.usuario.findUniqueOrThrow({ where: { id: d.id } });
    const dejaDeSerAdminActivo = previo.rol === "ADMINISTRADOR" && previo.activo && (d.rol !== "ADMINISTRADOR" || !activo);
    if (dejaDeSerAdminActivo && (await otrosAdminsActivos(d.id)) === 0) {
      throw new ErrorNegocio("Tiene que quedar al menos un administrador activo.");
    }
    await db.usuario.update({
      where: { id: d.id },
      data: { nombre: d.nombre, email: d.email || null, rol: d.rol, activo },
    });
    await registrarAuditoria({
      usuarioId: admin.id,
      accion: "usuario_editado",
      entidad: "usuario",
      entidadId: d.id,
      anterior: { nombre: previo.nombre, rol: previo.rol, activo: previo.activo },
      nuevo: { nombre: d.nombre, rol: d.rol, activo },
    });
    revalidatePath("/configuracion/usuarios");
    return { ok: true, mensaje: "Cambios guardados." };
  });
}

export async function restablecerPassword(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const admin = await requerirPermiso("gestionarUsuariosYConfiguracion");
    const id = z.coerce.number().int().parse(texto(fd, "id"));
    const nueva = password.parse(String(fd.get("password") ?? ""));
    await db.usuario.update({ where: { id }, data: { passwordHash: await bcrypt.hash(nueva, 10) } });
    await registrarAuditoria({ usuarioId: admin.id, accion: "password_restablecida", entidad: "usuario", entidadId: id });
    return { ok: true, mensaje: "Contraseña restablecida." };
  });
}

export async function cambiarMiPassword(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const actual = await usuarioActual();
    if (!actual) throw new ErrorNegocio("Tu sesión venció. Volvé a ingresar.");
    const u = await db.usuario.findUniqueOrThrow({ where: { id: actual.id } });
    const vieja = String(fd.get("actual") ?? "");
    const nueva = String(fd.get("nueva") ?? "");
    const repetir = String(fd.get("repetir") ?? "");
    if (!(await bcrypt.compare(vieja, u.passwordHash))) throw new ErrorNegocio("La contraseña actual no es correcta.", { actual: "No coincide." });
    const val = password.safeParse(nueva);
    if (!val.success) throw new ErrorNegocio("La contraseña nueva es muy corta.", { nueva: val.error.issues[0].message });
    if (nueva !== repetir) throw new ErrorNegocio("Las contraseñas nuevas no coinciden.", { repetir: "No coincide." });
    await db.usuario.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(nueva, 10) } });
    await registrarAuditoria({ usuarioId: u.id, accion: "password_cambiada", entidad: "usuario", entidadId: u.id });
    return { ok: true, mensaje: "Contraseña actualizada." };
  });
}
