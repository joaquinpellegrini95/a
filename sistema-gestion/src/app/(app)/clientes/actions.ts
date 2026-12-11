"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { puede } from "@/lib/permisos";
import { requerirPermiso, usuarioActual } from "@/lib/sesion";
import { ErrorNegocio, marcado, protegido, protegidoDatos, texto, type EstadoForm, type Resultado } from "@/lib/acciones";
import { registrarAuditoria } from "@/lib/auditoria";
import { parsearNumero } from "@/lib/dinero";
import { anularPagoCliente, registrarPagoCliente } from "@/lib/pagos-cuenta";

const esquema = z.object({
  id: z.coerce.number().int().optional(),
  nombre: z.string().min(2, "Ingresá el nombre o razón social.").max(120),
  tipoDocumento: z.enum(["", "DNI", "CUIT", "CUIL"]),
  documento: z.string().max(20),
  condicionIva: z.enum(["RESPONSABLE_INSCRIPTO", "MONOTRIBUTO", "EXENTO", "CONSUMIDOR_FINAL"]),
  telefono: z.string().max(60),
  email: z.string().email("Email inválido.").or(z.literal("")),
  direccion: z.string().max(200),
  notas: z.string().max(1000),
});

function validarDocumento(tipo: string, doc: string) {
  if (!doc) return;
  const limpio = doc.replace(/[-.\s]/g, "");
  if (!/^\d+$/.test(limpio)) throw new ErrorNegocio("El documento solo lleva números.", { documento: "Solo números." });
  if (tipo === "DNI" && (limpio.length < 7 || limpio.length > 8)) throw new ErrorNegocio("El DNI tiene 7 u 8 números.", { documento: "DNI inválido." });
  if ((tipo === "CUIT" || tipo === "CUIL") && limpio.length !== 11) throw new ErrorNegocio("El CUIT/CUIL tiene 11 números.", { documento: "11 números." });
}

export async function guardarCliente(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  let destino: string | null = null;
  const r = await protegido(async () => {
    const u = await usuarioActual();
    if (!u) throw new ErrorNegocio("Tu sesión venció. Volvé a ingresar.");
    const d = esquema.parse({
      id: texto(fd, "id") || undefined,
      nombre: texto(fd, "nombre"),
      tipoDocumento: texto(fd, "tipoDocumento"),
      documento: texto(fd, "documento"),
      condicionIva: texto(fd, "condicionIva") || "CONSUMIDOR_FINAL",
      telefono: texto(fd, "telefono"),
      email: texto(fd, "email"),
      direccion: texto(fd, "direccion"),
      notas: texto(fd, "notas"),
    });
    validarDocumento(d.tipoDocumento, d.documento);
    const gestion = puede(u.rol, "editarProductos");
    // Límite de crédito: solo lo define un encargado o administrador. Vacío = sin límite.
    const crudoLimite = texto(fd, "limiteCredito");
    let limite = undefined as number | null | undefined;
    if (gestion) {
      if (crudoLimite === "") limite = null;
      else {
        const n = parsearNumero(crudoLimite);
        if (n === null || n.isNegative()) throw new ErrorNegocio("Límite de crédito inválido.", { limiteCredito: "Número inválido." });
        limite = n.toNumber();
      }
    }
    const datos = {
      nombre: d.nombre,
      tipoDocumento: d.tipoDocumento || null,
      documento: d.documento.replace(/[-.\s]/g, "") || null,
      condicionIva: d.condicionIva,
      telefono: d.telefono || null,
      email: d.email || null,
      direccion: d.direccion || null,
      notas: d.notas || null,
    };
    if (d.id) {
      if (!gestion) throw new ErrorNegocio("No tenés permiso para editar clientes.");
      const previo = await db.cliente.findUniqueOrThrow({ where: { id: d.id } });
      const activo = marcado(fd, "activo");
      await db.cliente.update({ where: { id: d.id }, data: { ...datos, limiteCredito: limite ?? null, activo } });
      await registrarAuditoria({ usuarioId: u.id, accion: "cliente_editado", entidad: "cliente", entidadId: d.id, anterior: { nombre: previo.nombre, limiteCredito: previo.limiteCredito?.toFixed(2) ?? null, activo: previo.activo }, nuevo: { ...datos, limiteCredito: limite ?? null, activo } });
    } else {
      if (!puede(u.rol, "vender")) throw new ErrorNegocio("No tenés permiso para crear clientes.");
      // Un vendedor crea clientes sin crédito (límite 0): un encargado se lo habilita después.
      const creado = await db.cliente.create({ data: { ...datos, limiteCredito: gestion ? (limite ?? null) : 0 } });
      await registrarAuditoria({ usuarioId: u.id, accion: "cliente_creado", entidad: "cliente", entidadId: creado.id, nuevo: datos });
      destino = `/clientes/${creado.id}?creado=1`;
    }
    revalidatePath("/clientes");
    return { ok: true, mensaje: "Cliente guardado." };
  });
  if (destino) redirect(destino);
  return r;
}

/** Alta rápida desde la pantalla de venta. */
export async function crearClienteRapido(nombre: string, telefono: string): Promise<Resultado<{ id: number; nombre: string }>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("vender");
    const n = z.string().trim().min(2, "Ingresá el nombre.").max(120).parse(nombre);
    const gestion = puede(u.rol, "editarProductos");
    const c = await db.cliente.create({ data: { nombre: n, telefono: telefono.trim().slice(0, 60) || null, limiteCredito: gestion ? null : 0 } });
    await registrarAuditoria({ usuarioId: u.id, accion: "cliente_creado", entidad: "cliente", entidadId: c.id, nuevo: { nombre: n } });
    revalidatePath("/clientes");
    return { id: c.id, nombre: c.nombre };
  });
}

export async function buscarClientes(q: string): Promise<{ id: number; nombre: string; documento: string | null; saldo: string; limite: string | null }[]> {
  await requerirPermiso("vender");
  const palabras = q.trim().slice(0, 80).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];
  const lista = await db.cliente.findMany({
    where: { activo: true, AND: palabras.map((w) => ({ OR: [{ nombre: { contains: w, mode: "insensitive" as const } }, { documento: { contains: w } }] })) },
    orderBy: { nombre: "asc" },
    take: 8,
  });
  return lista.map((c) => ({ id: c.id, nombre: c.nombre, documento: c.documento, saldo: c.saldo.toFixed(2), limite: c.limiteCredito?.toFixed(2) ?? null }));
}

export async function registrarPagoAccion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("registrarPagosClientes");
    const clienteId = z.coerce.number().int().parse(texto(fd, "clienteId"));
    const medioPagoId = z.coerce.number().int().parse(texto(fd, "medioPagoId"));
    const monto = parsearNumero(texto(fd, "monto"));
    if (monto === null) throw new ErrorNegocio("Ingresá un monto válido.", { monto: "Monto inválido." });
    await registrarPagoCliente({ clienteId, medioPagoId, monto, usuarioId: u.id, observaciones: texto(fd, "observaciones") });
    revalidatePath(`/clientes/${clienteId}`);
    revalidatePath("/clientes");
    revalidatePath("/caja");
    return { ok: true, mensaje: "Pago registrado." };
  });
}

export async function anularPagoClienteAccion(pagoId: number, motivo: string): Promise<Resultado<null>> {
  return protegidoDatos(async () => {
    const u = await requerirPermiso("anularVentas");
    await anularPagoCliente({ pagoId, usuarioId: u.id, motivo });
    revalidatePath("/clientes");
    revalidatePath("/caja");
    return null;
  });
}
