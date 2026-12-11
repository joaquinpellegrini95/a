import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { sembrarBase } from "@/lib/seed-base";

/**
 * Primer arranque (por ejemplo, al publicar en Vercel sin terminal):
 * si todavía no hay ningún usuario y están definidas ADMIN_PASSWORD (y opcionalmente ADMIN_USUARIO),
 * crea los datos de referencia (lista general, medios de pago, configuración) y el administrador inicial.
 * Si ya hay usuarios no hace nada, así que es seguro dejarlo corriendo en cada arranque.
 */
export async function asegurarAdministradorInicial(
  db: PrismaClient,
  env: Record<string, string | undefined> = process.env,
): Promise<"creado" | "ya_existe" | "sin_configurar"> {
  if ((await db.usuario.count()) > 0) return "ya_existe";
  const password = env.ADMIN_PASSWORD;
  if (!password || password.length < 8) return "sin_configurar";
  const usuario = (env.ADMIN_USUARIO || "admin").trim().toLowerCase();
  await sembrarBase(db);
  try {
    await db.usuario.create({
      data: { nombre: "Administrador", usuario, rol: "ADMINISTRADOR", passwordHash: await bcrypt.hash(password, 10) },
    });
  } catch {
    // Otro arranque simultáneo lo creó primero.
    return "ya_existe";
  }
  return "creado";
}
