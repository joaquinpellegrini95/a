import type { NextAuthConfig } from "next-auth";

const DOCE_HORAS = 12 * 60 * 60;

/** Configuración compatible con el runtime "edge" (la usa el middleware). */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: DOCE_HORAS }, // la sesión se cierra sola a las 12 h
  jwt: { maxAge: DOCE_HORAS },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const enLogin = request.nextUrl.pathname === "/login";
      const logueado = !!auth?.user;
      if (enLogin) return logueado ? Response.redirect(new URL("/", request.nextUrl)) : true;
      return logueado;
    },
    jwt({ token, user }) {
      if (user) {
        token.uid = Number(user.id);
      }
      return token;
    },
    session({ session, token }) {
      if (token.uid) session.user.id = String(token.uid);
      return session;
    },
  },
} satisfies NextAuthConfig;
