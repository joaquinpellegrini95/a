"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requerirPermiso } from "@/lib/sesion";
import { ErrorNegocio } from "@/lib/errores";
import { protegido, texto, type EstadoForm } from "@/lib/acciones";
import { abrirCaja, cajaAbiertaDe, cerrarCaja, movimientoManual } from "@/lib/caja";
import { parsearNumero } from "@/lib/dinero";

function monto(fd: FormData, campo: string, etiqueta: string) {
  const n = parsearNumero(texto(fd, campo) || "0");
  if (n === null || n.isNegative()) throw new ErrorNegocio(`${etiqueta}: ingresá un monto válido.`, { [campo]: "Monto inválido." });
  return n;
}

export async function abrirCajaAccion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("abrirCerrarCaja");
    await abrirCaja(u.id, monto(fd, "montoInicial", "Monto inicial"));
    revalidatePath("/caja");
    revalidatePath("/");
    return { ok: true, mensaje: "Caja abierta." };
  });
}

export async function movimientoManualAccion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("abrirCerrarCaja");
    const d = z
      .object({ tipo: z.enum(["INGRESO", "EGRESO"]), medioPagoId: z.coerce.number().int(), categoria: z.string().min(1, "Elegí una categoría."), descripcion: z.string().min(2, "Escribí una descripción.").max(200) })
      .parse({ tipo: texto(fd, "tipo"), medioPagoId: texto(fd, "medioPagoId"), categoria: texto(fd, "categoria"), descripcion: texto(fd, "descripcion") });
    const m = monto(fd, "monto", "Monto");
    if (m.lte(0)) throw new ErrorNegocio("El monto tiene que ser mayor a cero.", { monto: "Mayor a cero." });
    await movimientoManual({ usuarioId: u.id, ...d, monto: m });
    revalidatePath("/caja");
    return { ok: true, mensaje: "Movimiento registrado." };
  });
}

export async function cerrarCajaAccion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  let cerradaId: number | null = null;
  const r = await protegido(async () => {
    const u = await requerirPermiso("abrirCerrarCaja");
    const caja = await cajaAbiertaDe(u.id);
    if (!caja) throw new ErrorNegocio("No tenés una caja abierta.");
    const contado = parsearNumero(texto(fd, "contadoEfectivo"));
    if (contado === null || contado.isNegative()) throw new ErrorNegocio("Ingresá el efectivo que contaste.", { contadoEfectivo: "Obligatorio." });
    const c = await cerrarCaja({ cajaId: caja.id, usuarioId: u.id, contadoEfectivo: contado, observaciones: texto(fd, "observaciones") });
    cerradaId = c.id;
    revalidatePath("/caja");
    revalidatePath("/");
    return { ok: true, mensaje: "Caja cerrada." };
  });
  if (cerradaId) {
    const { redirect } = await import("next/navigation");
    redirect(`/caja/${cerradaId}`);
  }
  return r;
}
