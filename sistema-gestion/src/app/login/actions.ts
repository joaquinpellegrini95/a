"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import type { EstadoForm } from "@/lib/acciones";

export async function ingresar(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  try {
    await signIn("credentials", {
      usuario: String(fd.get("usuario") ?? "").trim().toLowerCase(),
      password: String(fd.get("password") ?? ""),
      redirectTo: "/",
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof AuthError) return { mensaje: "Usuario o contraseña incorrectos." };
    throw e; // la redirección de éxito también es una excepción
  }
}
