"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requerirPermiso } from "@/lib/sesion";
import { ErrorNegocio } from "@/lib/errores";
import { protegido, protegidoDatos, texto, type EstadoForm, type Resultado } from "@/lib/acciones";
import { cargarComprobanteManual } from "@/lib/comprobantes";
import { anularPresupuesto, anularVenta, buscarProductosVenta, catalogoVenta, type ProductoCatalogo, crearPresupuesto, crearVenta, devolverItems, type ProductoVenta } from "@/lib/ventas";

const numeroTexto = z.union([z.string(), z.number()]).transform((v) => String(v));
const descuento = z.object({ tipo: z.enum(["PORCENTAJE", "MONTO"]), valor: numeroTexto }).nullable().optional();
const item = z.object({ productoId: z.number().int(), cantidad: numeroTexto, descuentoLinea: descuento });
const autorizacion = z.object({ usuario: z.string().trim().min(1), password: z.string().min(1) }).nullable().optional();

const esquemaVenta = z.object({
  items: z.array(item).max(200),
  descuentoGeneral: descuento,
  pagos: z.array(z.object({ medioPagoId: z.number().int(), monto: numeroTexto, entregado: numeroTexto.nullable().optional() })).min(1).max(6),
  comprobante: z.object({ tipo: z.enum(["A", "B", "C", "TICKET"]).nullable().optional(), puntoVenta: z.string().max(10).nullable().optional(), numero: z.string().max(30).nullable().optional() }).optional(),
  observaciones: z.string().max(500).nullable().optional(),
  presupuestoId: z.number().int().nullable().optional(),
  clienteId: z.number().int().nullable().optional(),
  autorizacion,
});

/** Verifica las credenciales de un encargado o administrador que autoriza un descuento. */
async function verificarSupervisor(a: { usuario: string; password: string } | null | undefined): Promise<number | null> {
  if (!a) return null;
  const u = await db.usuario.findUnique({ where: { usuario: a.usuario.trim().toLowerCase() } });
  const ok = u && u.activo && (u.rol === "ENCARGADO" || u.rol === "ADMINISTRADOR") && (await bcrypt.compare(a.password, u.passwordHash));
  if (!ok) throw new ErrorNegocio("Usuario o contraseña del encargado incorrectos.", { autorizacion: "incorrecta" });
  return u.id;
}

export async function buscarProductos(q: string): Promise<ProductoVenta[]> {
  await requerirPermiso("vender");
  return buscarProductosVenta(q.slice(0, 80));
}

export async function cargarCatalogo(): Promise<ProductoCatalogo[]> {
  await requerirPermiso("vender");
  return catalogoVenta();
}

export async function confirmarVenta(payload: unknown): Promise<Resultado<{ ventaId: number; numero: number; total: string; vuelto: string; advertenciasStock: { producto: string; stock: string }[] }>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("vender");
    const d = esquemaVenta.parse(payload);
    const autorizadoPorId = await verificarSupervisor(d.autorizacion);
    const r = await crearVenta({ usuarioId: u.id, rol: u.rol, items: d.items, descuentoGeneral: d.descuentoGeneral, pagos: d.pagos, comprobante: d.comprobante, observaciones: d.observaciones, presupuestoId: d.presupuestoId, clienteId: d.clienteId, autorizadoPorId });
    revalidatePath("/ventas");
    revalidatePath("/caja");
    revalidatePath("/productos");
    revalidatePath("/presupuestos");
    return r;
  });
}

export async function guardarPresupuesto(payload: unknown): Promise<Resultado<{ presupuestoId: number; numero: number }>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("vender");
    const d = esquemaVenta
      .pick({ items: true, descuentoGeneral: true, observaciones: true, autorizacion: true })
      .extend({ clienteNombre: z.string().max(120).nullable().optional(), diasVigencia: z.number().int().min(1).max(365).nullable().optional() })
      .parse(payload);
    const autorizadoPorId = await verificarSupervisor(d.autorizacion);
    const r = await crearPresupuesto({ usuarioId: u.id, rol: u.rol, items: d.items, descuentoGeneral: d.descuentoGeneral, clienteNombre: d.clienteNombre, observaciones: d.observaciones, diasVigencia: d.diasVigencia, autorizadoPorId });
    revalidatePath("/presupuestos");
    return r;
  });
}

export async function anularVentaAccion(ventaId: number, motivo: string): Promise<Resultado<null>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("anularVentas");
    await anularVenta({ ventaId, usuarioId: u.id, motivo });
    revalidatePath("/ventas");
    revalidatePath(`/ventas/${ventaId}`);
    revalidatePath("/caja");
    revalidatePath("/productos");
    return null;
  });
}

export async function devolverAccion(payload: { ventaId: number; medioPagoId: number; motivo: string; items: { ventaItemId: number; cantidad: string }[] }): Promise<Resultado<{ total: string }>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("anularVentas");
    const d = z
      .object({ ventaId: z.number().int(), medioPagoId: z.number().int(), motivo: z.string().max(300), items: z.array(z.object({ ventaItemId: z.number().int(), cantidad: z.string() })) })
      .parse(payload);
    const r = await devolverItems({ ...d, usuarioId: u.id });
    revalidatePath(`/ventas/${d.ventaId}`);
    revalidatePath("/caja");
    revalidatePath("/productos");
    return { total: r.total };
  });
}

export async function anularPresupuestoAccion(presupuestoId: number): Promise<Resultado<null>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("vender");
    await anularPresupuesto(presupuestoId, u.id);
    revalidatePath("/presupuestos");
    revalidatePath(`/presupuestos/${presupuestoId}`);
    return null;
  });
}

export async function cargarComprobanteAccion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("anularVentas"); // gestión: encargado y administrador
    const ventaId = Number(texto(fd, "ventaId"));
    await cargarComprobanteManual({ ventaId, usuarioId: u.id, tipo: texto(fd, "tipo"), puntoVenta: texto(fd, "puntoVenta"), numero: texto(fd, "numero") });
    revalidatePath(`/ventas/${ventaId}`);
    return { ok: true, mensaje: "Comprobante cargado." };
  });
}
