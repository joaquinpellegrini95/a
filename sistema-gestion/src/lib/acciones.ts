import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { ErrorPermiso } from "@/lib/sesion";

export type EstadoForm = {
  ok?: boolean;
  mensaje?: string;
  errores?: Record<string, string>;
};

export class ErrorNegocio extends Error {
  constructor(
    mensaje: string,
    public errores?: Record<string, string>,
  ) {
    super(mensaje);
  }
}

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
