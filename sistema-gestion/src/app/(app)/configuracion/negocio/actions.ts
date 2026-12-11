"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requerirPermiso } from "@/lib/sesion";
import { marcado, protegido, texto, type EstadoForm } from "@/lib/acciones";
import { registrarAuditoria } from "@/lib/auditoria";
import { parsearNumero } from "@/lib/dinero";

const numero = (min: number, max: number, msg: string) =>
  z.string().transform((s, ctx) => {
    const n = parsearNumero(s === "" ? "0" : s);
    if (n === null || n.lt(min) || n.gt(max)) {
      ctx.addIssue({ code: "custom", message: msg });
      return z.NEVER;
    }
    return n.toString();
  });

const esquema = z.object({
  nombreNegocio: z.string().min(1, "Ingresá el nombre del negocio."),
  cuit: z.string().regex(/^(\d{2}-?\d{8}-?\d)?$/, "CUIT inválido (11 dígitos).").or(z.literal("")),
  direccion: z.string(),
  telefono: z.string(),
  condicionIva: z.enum(["RESPONSABLE_INSCRIPTO", "MONOTRIBUTO", "EXENTO", "CONSUMIDOR_FINAL"]),
  limiteDescuentoVendedor: numero(0, 100, "Ingresá un porcentaje entre 0 y 100."),
  redondeoEfectivo: numero(0, 1000, "Ingresá un múltiplo entre 0 y 1000 (0 = sin redondeo)."),
  diasVencimientoPresupuesto: z.coerce.number().int().min(1, "Mínimo 1 día.").max(365, "Máximo 365 días."),
});

export async function guardarNegocio(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const admin = await requerirPermiso("gestionarUsuariosYConfiguracion");
    const d = esquema.parse({
      nombreNegocio: texto(fd, "nombreNegocio"),
      cuit: texto(fd, "cuit"),
      direccion: texto(fd, "direccion"),
      telefono: texto(fd, "telefono"),
      condicionIva: texto(fd, "condicionIva"),
      limiteDescuentoVendedor: texto(fd, "limiteDescuentoVendedor"),
      redondeoEfectivo: texto(fd, "redondeoEfectivo"),
      diasVencimientoPresupuesto: texto(fd, "diasVencimientoPresupuesto") || 7,
    });
    const permitirDescuentos = marcado(fd, "permitirDescuentos");
    const permitirStockNegativo = marcado(fd, "permitirStockNegativo");
    const previo = await db.configuracion.findUnique({ where: { id: 1 } });
    const datos = {
      nombreNegocio: d.nombreNegocio,
      cuit: d.cuit || null,
      direccion: d.direccion || null,
      telefono: d.telefono || null,
      condicionIva: d.condicionIva,
      limiteDescuentoVendedor: d.limiteDescuentoVendedor,
      redondeoEfectivo: d.redondeoEfectivo,
      permitirStockNegativo,
      permitirDescuentos,
      diasVencimientoPresupuesto: d.diasVencimientoPresupuesto,
    };
    await db.configuracion.upsert({ where: { id: 1 }, create: { id: 1, ...datos }, update: datos });
    await registrarAuditoria({ usuarioId: admin.id, accion: "configuracion_editada", entidad: "configuracion", entidadId: 1, anterior: previo, nuevo: datos });
    revalidatePath("/", "layout");
    return { ok: true, mensaje: "Configuración guardada." };
  });
}
