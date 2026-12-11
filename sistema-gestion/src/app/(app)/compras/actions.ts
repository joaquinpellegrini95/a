"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requerirPermiso } from "@/lib/sesion";
import { protegidoDatos, type Resultado } from "@/lib/acciones";
import { crearCompra, anularCompra } from "@/lib/compras";

const num = z.union([z.string(), z.number()]).transform((v) => String(v));

export interface ProductoCompra {
  id: number;
  codigo: string;
  nombre: string;
  unidad: string;
  costo: string;
  stock: string;
}

export async function buscarProductosCompra(q: string): Promise<ProductoCompra[]> {
  await requerirPermiso("cargarComprasAjustarStock");
  const palabras = q.trim().slice(0, 80).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];
  const lista = await db.producto.findMany({
    where: { activo: true, AND: palabras.map((w) => ({ OR: [{ nombre: { contains: w, mode: "insensitive" as const } }, { codigo: { contains: w, mode: "insensitive" as const } }, { codigosBarra: { some: { codigo: w } } }] })) },
    orderBy: { nombre: "asc" },
    take: 10,
  });
  return lista.map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, costo: p.costo.toFixed(2), stock: p.stockActual.toString() }));
}

const esquema = z.object({
  proveedorId: z.number().int(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida."),
  tipoComprobante: z.string().max(40).nullable().optional(),
  numeroComprobante: z.string().max(40).nullable().optional(),
  items: z.array(z.object({ productoId: z.number().int(), cantidad: num, costoUnitario: num })).min(1, "Agregá al menos un producto.").max(300),
  actualizarCostos: z.boolean(),
  observaciones: z.string().max(500).nullable().optional(),
  pago: z.object({ medioPagoId: z.number().int(), monto: num }).nullable().optional(),
});

export async function confirmarCompra(payload: unknown): Promise<Resultado<{ compraId: number; numero: number }>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("cargarComprasAjustarStock");
    const d = esquema.parse(payload);
    const r = await crearCompra({ ...d, usuarioId: u.id, fecha: new Date(`${d.fecha}T12:00:00-03:00`) });
    revalidatePath("/compras");
    revalidatePath("/productos");
    revalidatePath("/proveedores");
    revalidatePath("/caja");
    return { compraId: r.compraId, numero: r.numero };
  });
}

export async function anularCompraAccion(compraId: number, motivo: string): Promise<Resultado<null>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("cargarComprasAjustarStock");
    await anularCompra({ compraId, usuarioId: u.id, motivo });
    revalidatePath("/compras");
    revalidatePath(`/compras/${compraId}`);
    revalidatePath("/productos");
    revalidatePath("/proveedores");
    return null;
  });
}
