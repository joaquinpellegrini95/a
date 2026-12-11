import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { authConfig } from "@/auth.config";

const credenciales = z.object({
  usuario: z.string().trim().min(1),
  password: z.string().min(1),
});

// Hash de relleno para que el tiempo de respuesta no revele si el usuario existe.
const HASH_FALSO = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8Zr8g1hS8n3wXkT0uPq0y1F1c0Zr3e";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { usuario: {}, password: {} },
      async authorize(raw) {
        const parsed = credenciales.safeParse(raw);
        if (!parsed.success) return null;
        const { usuario, password } = parsed.data;
        const u = await db.usuario.findUnique({ where: { usuario: usuario.toLowerCase() } });
        const ok = await bcrypt.compare(password, u?.passwordHash ?? HASH_FALSO);
        if (!u || !ok || !u.activo) return null;
        await db.usuario.update({ where: { id: u.id }, data: { ultimoAcceso: new Date() } });
        return { id: String(u.id), name: u.nombre };
      },
    }),
  ],
});
