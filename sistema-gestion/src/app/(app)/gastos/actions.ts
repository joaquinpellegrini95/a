"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requerirPermiso } from "@/lib/sesion";
import { marcado, protegido, protegidoDatos, texto, type EstadoForm, type Resultado } from "@/lib/acciones";
import { parsearNumero } from "@/lib/dinero";
import { anularGasto, registrarGasto } from "@/lib/gastos";
import { ErrorNegocio } from "@/lib/errores";

const categoria = z.enum(["ALQUILER", "SERVICIOS", "SUELDOS", "IMPUESTOS", "MERCADERIA_VARIOS", "OTROS"]);

export async function registrarGastoAccion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("verCostos");
    const monto = parsearNumero(texto(fd, "monto"));
    if (!monto) throw new ErrorNegocio("Ingresá el monto.", { monto: "Ingresá un monto." });
    const cat = categoria.safeParse(texto(fd, "categoria"));
    if (!cat.success) throw new ErrorNegocio("Elegí la categoría.", { categoria: "Elegí una categoría." });
    await registrarGasto({ usuarioId: u.id, fecha: texto(fd, "fecha"), categoria: cat.data, monto, descripcion: texto(fd, "descripcion"), sacarDeCaja: marcado(fd, "sacarDeCaja") });
    revalidatePath("/gastos");
    return { ok: true, mensaje: "Gasto registrado." };
  });
}

export async function anularGastoAccion(gastoId: number, motivo: string): Promise<Resultado<null>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("verCostos");
    await anularGasto({ gastoId, usuarioId: u.id, motivo });
    revalidatePath("/gastos");
    revalidatePath("/caja");
    return null;
  });
}
