import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { ErrorPermiso } from "@/lib/sesion";
import { ErrorNegocio } from "@/lib/errores";
import { ErrorCalculo } from "@/lib/venta-calculo";

export type EstadoForm = {
  ok?: boolean;
  mensaje?: string;
  errores?: Record<string, string>;
};

export { ErrorNegocio };

export function erroresDeZod(e: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of e.issues) {
    const campo = String(issue.path[0] ?? "");
    if (!(campo in out)) out[campo] = issue.message;
  }
  return out;
}

/** Envuelve una acción de servidor: traduce errores conocidos a mensajes para el usuario. */
export async function protegido(fn: () => Promise<EstadoForm>): Promise<EstadoForm> {
  try {
    return await fn();
  } catch (e) {
    if (isRedirectError(e)) throw e;
    if (e instanceof ErrorPermiso) return { mensaje: e.message };
    if (e instanceof ErrorNegocio) return { mensaje: e.message, errores: e.errores };
    if (e instanceof ErrorCalculo) return { mensaje: e.message };
    if (e instanceof ZodError) return { mensaje: "Revisá los datos marcados.", errores: erroresDeZod(e) };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { mensaje: "Ya existe un registro con ese valor (código, nombre o usuario repetido)." };
    }
    console.error(e);
    return { mensaje: "Ocurrió un error inesperado. Probá de nuevo." };
  }
}

/** Lee un campo de texto de un FormData (siempre string, recortado). */
export const texto = (fd: FormData, campo: string): string => String(fd.get(campo) ?? "").trim();
export const marcado = (fd: FormData, campo: string): boolean => fd.get(campo) === "on" || fd.get(campo) === "true";

export type Resultado<T> = { ok: true; datos: T } | { ok: false; mensaje: string; errores?: Record<string, string> };

/** Como `protegido`, pero para acciones que devuelven datos (por ejemplo, el id de la venta creada). */
export async function protegidoDatos<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  const fallo: { r?: EstadoForm } = {};
  try {
    return { ok: true, datos: await fn() };
  } catch (e) {
    fallo.r = await protegido(async () => {
      throw e;
    });
  }
  return { ok: false, mensaje: fallo.r?.mensaje ?? "Ocurrió un error inesperado.", errores: fallo.r?.errores };
}
