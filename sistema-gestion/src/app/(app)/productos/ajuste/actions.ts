"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requerirPermiso } from "@/lib/sesion";
import { ErrorNegocio, protegido, texto, type EstadoForm } from "@/lib/acciones";
import { ajustarStock } from "@/lib/ajustes-stock";
import { parsearNumero } from "@/lib/dinero";

export async function ajustarStockAccion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("cargarComprasAjustarStock");
    const productoId = Number(texto(fd, "productoId"));
    if (!productoId) throw new ErrorNegocio("Elegí un producto.", { productoId: "Elegí un producto." });
    const modo = z.enum(["SUMAR", "RESTAR", "FIJAR"]).parse(texto(fd, "modo"));
    const cantidad = parsearNumero(texto(fd, "cantidad"));
    if (cantidad === null) throw new ErrorNegocio("Ingresá una cantidad válida.", { cantidad: "Cantidad inválida." });
    const r = await ajustarStock({ productoId, modo, cantidad, motivo: texto(fd, "motivo"), detalle: texto(fd, "detalle"), usuarioId: u.id });
    revalidatePath("/productos");
    revalidatePath(`/productos/${productoId}`);
    revalidatePath("/productos/ajuste");
    return { ok: true, mensaje: `Ajuste registrado. Stock actual: ${r.saldo}.` };
  });
}
