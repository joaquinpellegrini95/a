import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { ErrorNegocio } from "@/lib/errores";
import { registrarAuditoria } from "@/lib/auditoria";

/** Tablas que se conservan al borrar los datos de prueba: personas, ajustes del negocio, medios de pago, listas de precios y la auditoría. */
const CONSERVAR = new Set(["_prisma_migrations", "usuarios", "configuracion", "medios_pago", "listas_precios", "auditoria"]);

import { FRASE_BORRAR } from "@/lib/reinicio-frase";

export { FRASE_BORRAR };

async function verificarAdministrador(usuarioId: number, password: string) {
  const u = await db.usuario.findUnique({ where: { id: usuarioId } });
  if (!u || !u.activo || u.rol !== "ADMINISTRADOR") throw new ErrorNegocio("Solo el administrador puede hacer esto.");
  if (!password || !(await bcrypt.compare(password, u.passwordHash))) throw new ErrorNegocio("La contraseña no es correcta.", { password: "Contraseña incorrecta." });
}

/**
 * Deja el sistema "de fábrica" para empezar a trabajar: borra productos, categorías, marcas, proveedores, clientes,
 * ventas, presupuestos, compras, cajas, gastos y movimientos, y reinicia la numeración.
 * Conserva usuarios, datos del negocio, medios de pago (con sus comisiones) y listas de precios.
 * Solo se puede hacer ANTES de confirmar la puesta en marcha; después ya no hay forma de borrar.
 */
export async function borrarDatosDePrueba(a: { usuarioId: number; password: string; frase: string }) {
  if (a.frase.trim() !== FRASE_BORRAR) throw new ErrorNegocio(`Para confirmar escribí exactamente: ${FRASE_BORRAR}`, { frase: "No coincide." });
  await verificarAdministrador(a.usuarioId, a.password);
  const config = await db.configuracion.findUnique({ where: { id: 1 } });
  if (config?.puestaEnMarchaEn) throw new ErrorNegocio("El sistema ya está en uso real: por seguridad ya no se pueden borrar los datos.");
  const tablas = (await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)
    .map((t) => t.tablename)
    .filter((t) => !CONSERVAR.has(t));
  if (tablas.length === 0) return { tablasBorradas: 0 };
  const lista = tablas.map((t) => `"${t}"`).join(", ");
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`TRUNCATE ${lista} RESTART IDENTITY CASCADE`);
    await registrarAuditoria({ usuarioId: a.usuarioId, accion: "borrado_datos_de_prueba", entidad: "sistema" }, tx);
  });
  return { tablasBorradas: tablas.length };
}

/** La dueña confirma que ya terminó de probar: desde acá el borrado de datos queda bloqueado para siempre. */
export async function confirmarPuestaEnMarcha(a: { usuarioId: number; password: string }) {
  await verificarAdministrador(a.usuarioId, a.password);
  const config = await db.configuracion.findUnique({ where: { id: 1 } });
  if (config?.puestaEnMarchaEn) return;
  await db.$transaction(async (tx) => {
    await tx.configuracion.upsert({ where: { id: 1 }, update: { puestaEnMarchaEn: new Date() }, create: { id: 1, puestaEnMarchaEn: new Date() } });
    await registrarAuditoria({ usuarioId: a.usuarioId, accion: "puesta_en_marcha", entidad: "sistema" }, tx);
  });
}
