"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requerirPermiso } from "@/lib/sesion";
import { marcado, protegido, texto, type EstadoForm } from "@/lib/acciones";
import { registrarAuditoria } from "@/lib/auditoria";
import { parsearNumero } from "@/lib/dinero";

const porcentaje = z.string().transform((s, ctx) => {
  const n = parsearNumero(s === "" ? "0" : s);
  if (n === null || n.lt(0) || n.gt(100)) {
    ctx.addIssue({ code: "custom", message: "Ingresá un porcentaje entre 0 y 100." });
    return z.NEVER;
  }
  return n.toString();
});

const esquema = z.object({
  id: z.coerce.number().int().optional(),
  nombre: z.string().min(2, "Ingresá el nombre."),
  tipo: z.enum(["EFECTIVO", "DEBITO", "CREDITO", "TRANSFERENCIA", "QR", "CUENTA_CORRIENTE"]),
  recargo: porcentaje,
  comision: porcentaje,
  orden: z.coerce.number().int().min(0).default(0),
});

export async function guardarMedioPago(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const admin = await requerirPermiso("gestionarUsuariosYConfiguracion");
    const d = esquema.parse({
      id: texto(fd, "id") || undefined,
      nombre: texto(fd, "nombre"),
      tipo: texto(fd, "tipo"),
      recargo: texto(fd, "recargo"),
      comision: texto(fd, "comision"),
      orden: texto(fd, "orden") || 0,
    });
    const activo = fd.has("id") ? marcado(fd, "activo") : true;
    const datos = { nombre: d.nombre, tipo: d.tipo, recargoPorcentaje: d.recargo, comisionPorcentaje: d.comision, orden: d.orden, activo };
    if (d.id) {
      const previo = await db.medioPago.findUniqueOrThrow({ where: { id: d.id } });
      await db.medioPago.update({ where: { id: d.id }, data: datos });
      await registrarAuditoria({ usuarioId: admin.id, accion: "medio_pago_editado", entidad: "medio_pago", entidadId: d.id, anterior: previo, nuevo: datos });
    } else {
      const creado = await db.medioPago.create({ data: datos });
      await registrarAuditoria({ usuarioId: admin.id, accion: "medio_pago_creado", entidad: "medio_pago", entidadId: creado.id, nuevo: datos });
    }
    revalidatePath("/configuracion/medios-pago");
    return { ok: true, mensaje: "Medio de pago guardado." };
  });
}
