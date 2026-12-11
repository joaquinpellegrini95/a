"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requerirPermiso } from "@/lib/sesion";
import { ErrorNegocio, marcado, protegido, texto, type EstadoForm } from "@/lib/acciones";
import { registrarAuditoria } from "@/lib/auditoria";
import { parsearNumero } from "@/lib/dinero";
import { recalcularPreciosDeLista } from "@/lib/precios";

const esquema = z.object({
  id: z.coerce.number().int().optional(),
  nombre: z.string().min(2, "Ingresá el nombre."),
  tipo: z.enum(["MARGEN", "FIJO"]),
  margen: z.string().transform((s, ctx) => {
    const n = parsearNumero(s === "" ? "0" : s);
    if (n === null || n.lt(-99) || n.gt(1000)) {
      ctx.addIssue({ code: "custom", message: "Ingresá un porcentaje válido." });
      return z.NEVER;
    }
    return n.toString();
  }),
});

export async function guardarListaPrecios(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const admin = await requerirPermiso("gestionarUsuariosYConfiguracion");
    const d = esquema.parse({
      id: texto(fd, "id") || undefined,
      nombre: texto(fd, "nombre"),
      tipo: texto(fd, "tipo"),
      margen: texto(fd, "margen"),
    });
    await db.$transaction(async (tx) => {
      if (d.id) {
        const previo = await tx.listaPrecio.findUniqueOrThrow({ where: { id: d.id } });
        const activo = marcado(fd, "activo");
        if (previo.esGeneral && !activo) throw new ErrorNegocio("La lista general no se puede desactivar.");
        await tx.listaPrecio.update({
          where: { id: d.id },
          data: { nombre: d.nombre, tipo: d.tipo, margen: d.tipo === "MARGEN" ? d.margen : 0, activo },
        });
        await registrarAuditoria(
          { usuarioId: admin.id, accion: "lista_precios_editada", entidad: "lista_precios", entidadId: d.id, anterior: { nombre: previo.nombre, tipo: previo.tipo, margen: previo.margen.toString() }, nuevo: { nombre: d.nombre, tipo: d.tipo, margen: d.margen } },
          tx,
        );
        // Si cambió el margen o el tipo, los precios automáticos se recalculan con el nuevo margen.
        if (d.tipo === "MARGEN" && (previo.tipo !== "MARGEN" || !previo.margen.equals(d.margen))) {
          await recalcularPreciosDeLista(tx, d.id, admin.id);
        }
      } else {
        const creada = await tx.listaPrecio.create({
          data: { nombre: d.nombre, tipo: d.tipo, margen: d.tipo === "MARGEN" ? d.margen : 0 },
        });
        await registrarAuditoria({ usuarioId: admin.id, accion: "lista_precios_creada", entidad: "lista_precios", entidadId: creada.id, nuevo: d }, tx);
        if (d.tipo === "MARGEN") await recalcularPreciosDeLista(tx, creada.id, admin.id);
      }
    }, { timeout: 120_000 });
    revalidatePath("/configuracion/listas-precios");
    revalidatePath("/productos");
    return { ok: true, mensaje: "Lista de precios guardada." };
  });
}
