"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requerirPermiso } from "@/lib/sesion";
import { protegidoDatos, type Resultado } from "@/lib/acciones";
import { aplicarAumento, calcularAumento } from "@/lib/precios-masivos";
import { parsearNumero } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/errores";

const idOpc = z.number().int().nullable().optional();
const esquema = z.object({
  categoriaId: idOpc,
  marcaId: idOpc,
  proveedorId: idOpc,
  porcentaje: z.string(),
  objetivo: z.enum(["PRECIO", "COSTO", "AMBOS"]),
  multiplo: z.string(),
});

function leer(payload: unknown) {
  const d = esquema.parse(payload);
  const porcentaje = parsearNumero(d.porcentaje);
  if (porcentaje === null) throw new ErrorNegocio("Ingresá un porcentaje válido.", { porcentaje: "Porcentaje inválido." });
  const multiplo = parsearNumero(d.multiplo === "" ? "0" : d.multiplo);
  if (multiplo === null || multiplo.isNegative()) throw new ErrorNegocio("Redondeo inválido.", { multiplo: "Número inválido." });
  return { filtro: { categoriaId: d.categoriaId ?? null, marcaId: d.marcaId ?? null, proveedorId: d.proveedorId ?? null }, porcentaje, objetivo: d.objetivo, multiploRedondeo: multiplo };
}

export interface FilaVistaPrevia {
  id: number;
  nombre: string;
  costoAntes: string;
  costoDespues: string;
  precioAntes: string | null;
  precioDespues: string | null;
}

export async function previsualizarAumentoAccion(payload: unknown): Promise<Resultado<{ total: number; filas: FilaVistaPrevia[]; cambian: number }>> {
  return protegidoDatos(async () => {
    await requerirPermiso("editarProductos");
    const filas = await calcularAumento(leer(payload));
    const cambian = filas.filter((f) => !f.costoAntes.equals(f.costoDespues) || (f.precioAntes && f.precioDespues && !f.precioAntes.equals(f.precioDespues))).length;
    return {
      total: filas.length,
      cambian,
      filas: filas.slice(0, 100).map((f) => ({ id: f.productoId, nombre: f.nombre, costoAntes: f.costoAntes.toFixed(2), costoDespues: f.costoDespues.toFixed(2), precioAntes: f.precioAntes?.toFixed(2) ?? null, precioDespues: f.precioDespues?.toFixed(2) ?? null })),
    };
  });
}

export async function aplicarAumentoAccion(payload: unknown): Promise<Resultado<{ productos: number; cambios: number }>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("editarProductos");
    const r = await aplicarAumento({ ...leer(payload), usuarioId: u.id });
    revalidatePath("/productos");
    return r;
  });
}

