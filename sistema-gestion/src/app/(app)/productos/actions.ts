"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requerirPermiso } from "@/lib/sesion";
import { ErrorNegocio, marcado, protegido, texto, type EstadoForm } from "@/lib/acciones";
import { registrarAuditoria } from "@/lib/auditoria";
import { D, parsearNumero, precioPorMargen } from "@/lib/dinero";
import { fijarPrecio, recalcularPreciosDeProducto } from "@/lib/precios";
import { moverStock } from "@/lib/stock";
import { formatearCodigo, siguienteCodigoNumerico } from "@/lib/codigos";
import { aplicarImportacion, vistaPreviaImportacion, type ResultadoImportacion, type VistaPreviaImportacion } from "@/lib/importacion-db";

const numero = (etiqueta: string, { min = 0, max = 99_999_999_999, vacioEs = "0" } = {}) =>
  z.string().transform((s, ctx) => {
    const n = parsearNumero(s === "" ? vacioEs : s);
    if (n === null || n.lt(min) || n.gt(max)) {
      ctx.addIssue({ code: "custom", message: `${etiqueta}: ingresá un número válido.` });
      return z.NEVER;
    }
    return n.toString();
  });

const idOpcional = z.string().transform((s) => (s === "" ? null : Number(s)));

const esquema = z.object({
  id: z.coerce.number().int().optional(),
  codigo: z.string().max(40),
  nombre: z.string().min(2, "Ingresá el nombre."),
  categoriaId: idOpcional,
  marcaId: idOpcional,
  proveedorId: idOpcional,
  unidad: z.enum(["UNIDAD", "KG", "METRO", "LITRO"]),
  alicuotaIva: z.enum(["0", "10.5", "21", "27"], { message: "Elegí una alícuota." }),
  costo: numero("Costo"),
  stockMinimo: numero("Stock mínimo"),
  stockInicial: numero("Stock inicial", { min: -99_999_999 }),
  fotoUrl: z.string().url("URL inválida.").or(z.literal("")),
});

function leerBarras(fd: FormData): string[] {
  return [...new Set(texto(fd, "codigosBarra").split(/[\s,;]+/).map((b) => b.trim()).filter(Boolean))];
}

export async function guardarProducto(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  let destino: string | null = null;
  const res = await protegido(async () => {
    const u = await requerirPermiso("editarProductos");
    const d = esquema.parse({
      id: texto(fd, "id") || undefined,
      codigo: texto(fd, "codigo"),
      nombre: texto(fd, "nombre"),
      categoriaId: texto(fd, "categoriaId"),
      marcaId: texto(fd, "marcaId"),
      proveedorId: texto(fd, "proveedorId"),
      unidad: texto(fd, "unidad") || "UNIDAD",
      alicuotaIva: D(texto(fd, "alicuotaIva") || "21").toString(),
      costo: texto(fd, "costo"),
      stockMinimo: texto(fd, "stockMinimo"),
      stockInicial: texto(fd, "stockInicial"),
      fotoUrl: texto(fd, "fotoUrl"),
    });
    const barras = leerBarras(fd);
    const listas = await db.listaPrecio.findMany({ where: { activo: true }, orderBy: [{ esGeneral: "desc" }, { nombre: "asc" }] });

    // Precio por lista: valor ingresado y si se calcula automáticamente con el margen.
    const preciosForm = listas.map((l) => {
      const crudo = texto(fd, `precio_${l.id}`);
      const auto = l.tipo === "MARGEN" && marcado(fd, `auto_${l.id}`);
      const p = crudo === "" ? null : parsearNumero(crudo);
      if (!auto && crudo !== "" && (p === null || p.isNegative())) {
        throw new ErrorNegocio(`Precio "${l.nombre}" inválido.`, { [`precio_${l.id}`]: "Número inválido." });
      }
      return { lista: l, precio: auto ? null : p, auto };
    });

    // El precio de venta de la lista general es obligatorio: sin él el producto no se puede vender.
    const general = preciosForm.find((x) => x.lista.esGeneral);
    if (general && !general.auto && (!general.precio || general.precio.lte(0))) {
      throw new ErrorNegocio("Ingresá el precio de venta.", { [`precio_${general.lista.id}`]: "Obligatorio, mayor a cero." });
    }

    const id = await db.$transaction(async (tx) => {
      // Códigos de barras: no pueden pertenecer a otro producto.
      if (barras.length > 0) {
        const ocupados = await tx.codigoBarra.findMany({
          where: { codigo: { in: barras }, ...(d.id ? { productoId: { not: d.id } } : {}) },
          include: { producto: { select: { codigo: true, nombre: true } } },
        });
        if (ocupados.length > 0) {
          const o = ocupados[0];
          throw new ErrorNegocio(`El código de barras ${o.codigo} ya pertenece a "${o.producto.nombre}" (${o.producto.codigo}).`, { codigosBarra: "Código repetido." });
        }
      }

      let productoId: number;
      const comunes = {
        nombre: d.nombre,
        categoriaId: d.categoriaId,
        marcaId: d.marcaId,
        proveedorId: d.proveedorId,
        unidad: d.unidad,
        alicuotaIva: d.alicuotaIva,
        costo: d.costo,
        stockMinimo: d.stockMinimo,
        fotoUrl: d.fotoUrl || null,
      };

      if (d.id) {
        const previo = await tx.producto.findUniqueOrThrow({ where: { id: d.id } });
        if (d.codigo && d.codigo !== previo.codigo) {
          const otro = await tx.producto.findUnique({ where: { codigo: d.codigo } });
          if (otro) throw new ErrorNegocio("Ya existe un producto con ese código.", { codigo: "Código repetido." });
        }
        await tx.producto.update({ where: { id: d.id }, data: { ...comunes, codigo: d.codigo || previo.codigo } });
        if (!previo.costo.equals(d.costo)) {
          await registrarAuditoria({ usuarioId: u.id, accion: "cambio_costo", entidad: "producto", entidadId: d.id, anterior: { costo: previo.costo.toFixed(2) }, nuevo: { costo: D(d.costo).toFixed(2) } }, tx);
        }
        productoId = d.id;
      } else {
        let codigo = d.codigo;
        if (codigo) {
          if (await tx.producto.findUnique({ where: { codigo } })) throw new ErrorNegocio("Ya existe un producto con ese código.", { codigo: "Código repetido." });
        } else codigo = formatearCodigo(await siguienteCodigoNumerico(tx));
        const creado = await tx.producto.create({ data: { ...comunes, codigo } });
        productoId = creado.id;
        if (!D(d.stockInicial).isZero()) {
          await moverStock(tx, { productoId, cantidad: d.stockInicial, tipo: "INICIAL", usuarioId: u.id, motivo: "Stock inicial" });
        }
        await registrarAuditoria({ usuarioId: u.id, accion: "producto_creado", entidad: "producto", entidadId: productoId, nuevo: { codigo, nombre: d.nombre } }, tx);
      }

      // Códigos de barras: la lista del formulario reemplaza a la anterior.
      await tx.codigoBarra.deleteMany({ where: { productoId, codigo: { notIn: barras } } });
      if (barras.length > 0) await tx.codigoBarra.createMany({ data: barras.map((codigo) => ({ codigo, productoId })), skipDuplicates: true });

      // Precios por lista.
      for (const { lista, precio, auto } of preciosForm) {
        if (auto) {
          await fijarPrecio(tx, { productoId, listaId: lista.id, precio: precioPorMargen(d.costo, lista.margen), fijo: false, usuarioId: u.id });
        } else if (precio) {
          await fijarPrecio(tx, { productoId, listaId: lista.id, precio, fijo: true, usuarioId: u.id });
        }
      }
      // Listas automáticas sin precio cargado: se calculan con el costo actual.
      await recalcularPreciosDeProducto(tx, productoId, u.id);
      return productoId;
    });

    revalidatePath("/productos");
    const cargarOtro = !d.id && texto(fd, "despues") === "otro";
    destino = d.id || cargarOtro ? null : `/productos/${id}?creado=1`;
    if (cargarOtro) return { ok: true, mensaje: `Producto "${d.nombre}" creado. Podés cargar el siguiente.` };
    return { ok: true, mensaje: "Producto guardado." };
  });
  if (destino) redirect(destino);
  return res;
}

export async function cambiarEstadoProducto(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("editarProductos");
    const id = z.coerce.number().int().parse(texto(fd, "id"));
    const activo = texto(fd, "activo") === "true";
    const previo = await db.producto.findUniqueOrThrow({ where: { id } });
    await db.producto.update({ where: { id }, data: { activo } });
    await registrarAuditoria({ usuarioId: u.id, accion: activo ? "producto_reactivado" : "producto_baja", entidad: "producto", entidadId: id, anterior: { activo: previo.activo }, nuevo: { activo } });
    revalidatePath("/productos");
    revalidatePath(`/productos/${id}`);
    return { ok: true, mensaje: activo ? "Producto reactivado." : "Producto dado de baja. Su historial se conserva." };
  });
}

/* ----------------------------- Importación ----------------------------- */

export type EstadoImportacion = EstadoForm & {
  vista?: VistaPreviaImportacion;
  resultado?: ResultadoImportacion;
};

async function leerArchivo(fd: FormData) {
  const archivo = fd.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) throw new ErrorNegocio("Elegí un archivo .xlsx o .csv.");
  if (archivo.size > 8 * 1024 * 1024) throw new ErrorNegocio("El archivo es muy grande (máximo 8 MB).");
  return { buffer: Buffer.from(await archivo.arrayBuffer()), nombre: archivo.name };
}

export async function previsualizarImportacion(_prev: EstadoImportacion, fd: FormData): Promise<EstadoImportacion> {
  try {
    await requerirPermiso("editarProductos");
    const { buffer, nombre } = await leerArchivo(fd);
    const vista = await vistaPreviaImportacion(buffer, nombre);
    return { ok: true, vista };
  } catch (e) {
    const r = await protegido(async () => {
      throw e;
    });
    return r;
  }
}

export async function confirmarImportacion(_prev: EstadoImportacion, fd: FormData): Promise<EstadoImportacion> {
  try {
    const u = await requerirPermiso("editarProductos");
    const { buffer, nombre } = await leerArchivo(fd);
    const resultado = await aplicarImportacion(buffer, nombre, { actualizarStock: marcado(fd, "actualizarStock") }, u.id);
    revalidatePath("/productos");
    return { ok: true, resultado };
  } catch (e) {
    return protegido(async () => {
      throw e;
    });
  }
}

/** Alta rápida de categoría o marca desde el formulario de producto (si ya existe, devuelve la existente). */
export async function crearRapido(tipo: "categoria" | "marca", nombre: string): Promise<{ ok: true; id: number; nombre: string } | { ok: false; mensaje: string }> {
  try {
    const u = await requerirPermiso("editarProductos");
    const n = z.string().trim().min(1, "Escribí el nombre.").max(80, "Nombre demasiado largo.").safeParse(nombre);
    if (!n.success) return { ok: false, mensaje: n.error.issues[0].message };
    const modelo = tipo === "categoria" ? db.categoria : db.marca;
    const existente = await (modelo as typeof db.categoria).findFirst({ where: { nombre: { equals: n.data, mode: "insensitive" } } });
    if (existente) {
      if (!existente.activo) await (modelo as typeof db.categoria).update({ where: { id: existente.id }, data: { activo: true } });
      return { ok: true, id: existente.id, nombre: existente.nombre };
    }
    const creado = await (modelo as typeof db.categoria).create({ data: { nombre: n.data } });
    await registrarAuditoria({ usuarioId: u.id, accion: `${tipo}_guardada`, entidad: tipo, entidadId: creado.id, nuevo: { nombre: n.data } });
    revalidatePath("/productos/categorias");
    return { ok: true, id: creado.id, nombre: creado.nombre };
  } catch (e) {
    const r = await protegido(async () => {
      throw e;
    });
    return { ok: false, mensaje: r.mensaje ?? "No se pudo crear." };
  }
}
