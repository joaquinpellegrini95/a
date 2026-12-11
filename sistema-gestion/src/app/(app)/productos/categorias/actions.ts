"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requerirPermiso } from "@/lib/sesion";
import { marcado, protegido, texto, type EstadoForm } from "@/lib/acciones";
import { registrarAuditoria } from "@/lib/auditoria";

const esquema = z.object({
  tipo: z.enum(["categoria", "marca"]),
  id: z.coerce.number().int().optional(),
  nombre: z.string().min(1, "Ingresá el nombre."),
});

export async function guardarCatalogo(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("editarProductos");
    const d = esquema.parse({ tipo: texto(fd, "tipo"), id: texto(fd, "id") || undefined, nombre: texto(fd, "nombre") });
    const activo = marcado(fd, "activo");
    if (d.tipo === "categoria") {
      if (d.id) await db.categoria.update({ where: { id: d.id }, data: { nombre: d.nombre, activo } });
      else await db.categoria.create({ data: { nombre: d.nombre } });
    } else if (d.id) await db.marca.update({ where: { id: d.id }, data: { nombre: d.nombre, activo } });
    else await db.marca.create({ data: { nombre: d.nombre } });
    await registrarAuditoria({ usuarioId: u.id, accion: `${d.tipo}_guardada`, entidad: d.tipo, entidadId: d.id ?? null, nuevo: { nombre: d.nombre } });
    revalidatePath("/productos/categorias");
    return { ok: true, mensaje: "Guardado." };
  });
}
