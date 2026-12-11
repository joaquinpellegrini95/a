"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requerirPermiso } from "@/lib/sesion";
import { ErrorNegocio, marcado, protegido, texto, type EstadoForm } from "@/lib/acciones";
import { registrarAuditoria } from "@/lib/auditoria";

const esquema = z.object({
  id: z.coerce.number().int().optional(),
  razonSocial: z.string().min(2, "Ingresá el nombre o razón social.").max(120),
  cuit: z.string().regex(/^(\d{2}-?\d{8}-?\d)?$/, "CUIT inválido (11 dígitos).").or(z.literal("")),
  condicionIva: z.enum(["RESPONSABLE_INSCRIPTO", "MONOTRIBUTO", "EXENTO", "CONSUMIDOR_FINAL"]),
  telefono: z.string().max(60),
  email: z.string().email("Email inválido.").or(z.literal("")),
  direccion: z.string().max(200),
  notas: z.string().max(1000),
});

export async function guardarProveedor(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  let destino: string | null = null;
  const r = await protegido(async () => {
    const u = await requerirPermiso("editarProductos");
    const d = esquema.parse({
      id: texto(fd, "id") || undefined,
      razonSocial: texto(fd, "razonSocial"),
      cuit: texto(fd, "cuit"),
      condicionIva: texto(fd, "condicionIva") || "RESPONSABLE_INSCRIPTO",
      telefono: texto(fd, "telefono"),
      email: texto(fd, "email"),
      direccion: texto(fd, "direccion"),
      notas: texto(fd, "notas"),
    });
    const repetido = await db.proveedor.findFirst({ where: { razonSocial: { equals: d.razonSocial, mode: "insensitive" }, ...(d.id ? { id: { not: d.id } } : {}) } });
    if (repetido) throw new ErrorNegocio("Ya existe un proveedor con ese nombre.", { razonSocial: "Nombre repetido." });
    const datos = { razonSocial: d.razonSocial, cuit: d.cuit || null, condicionIva: d.condicionIva, telefono: d.telefono || null, email: d.email || null, direccion: d.direccion || null, notas: d.notas || null };
    if (d.id) {
      const activo = marcado(fd, "activo");
      const previo = await db.proveedor.findUniqueOrThrow({ where: { id: d.id } });
      await db.proveedor.update({ where: { id: d.id }, data: { ...datos, activo } });
      await registrarAuditoria({ usuarioId: u.id, accion: "proveedor_editado", entidad: "proveedor", entidadId: d.id, anterior: { razonSocial: previo.razonSocial, activo: previo.activo }, nuevo: { ...datos, activo } });
    } else {
      const creado = await db.proveedor.create({ data: datos });
      await registrarAuditoria({ usuarioId: u.id, accion: "proveedor_creado", entidad: "proveedor", entidadId: creado.id, nuevo: datos });
      destino = "/proveedores?creado=1";
    }
    revalidatePath("/proveedores");
    revalidatePath("/productos");
    return { ok: true, mensaje: "Proveedor guardado." };
  });
  if (destino) redirect(destino);
  return r;
}
