import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { formatoARS, formatoCantidad } from "@/lib/dinero";
import { registrarAuditoria } from "@/lib/auditoria";
import { fijarPrecio, recalcularPreciosDeProducto } from "@/lib/precios";
import { moverStock } from "@/lib/stock";
import { formatearCodigo, siguienteCodigoNumerico } from "@/lib/codigos";
import {
  interpretarMatriz,
  leerMatriz,
  type ErrorImportacion,
  type FilaImportada,
} from "@/lib/importacion";

export interface OpcionesImportacion {
  /** Si es true, el stock del archivo reemplaza al actual en productos que ya existen (genera un ajuste). */
  actualizarStock: boolean;
}

export interface VistaPreviaImportacion {
  nuevos: number;
  actualizados: number;
  categoriasNuevas: string[];
  marcasNuevas: string[];
  proveedoresNuevos: string[];
  errores: ErrorImportacion[];
  columnasIgnoradas: string[];
  muestra: { fila: number; codigo: string; nombre: string; accion: "crear" | "actualizar"; precio?: string; costo?: string; stock?: string }[];
}

interface Preparado {
  filas: (FilaImportada & { accion: "crear" | "actualizar"; productoId?: number })[];
  errores: ErrorImportacion[];
  columnasIgnoradas: string[];
  categoriasNuevas: string[];
  marcasNuevas: string[];
  proveedoresNuevos: string[];
}

const minus = (s: string) => s.trim().toLowerCase();

async function preparar(buffer: Buffer, nombreArchivo: string): Promise<Preparado> {
  const matriz = await leerMatriz(buffer, nombreArchivo);
  const listas = await db.listaPrecio.findMany({ where: { activo: true } });
  const lectura = interpretarMatriz(
    matriz,
    listas.filter((l) => !l.esGeneral).map((l) => l.nombre),
  );

  const [productos, barras, cats, marcas, provs] = await Promise.all([
    db.producto.findMany({ select: { id: true, codigo: true } }),
    db.codigoBarra.findMany({ select: { codigo: true, producto: { select: { codigo: true } } } }),
    db.categoria.findMany({ select: { nombre: true } }),
    db.marca.findMany({ select: { nombre: true } }),
    db.proveedor.findMany({ select: { razonSocial: true } }),
  ]);
  const porCodigo = new Map(productos.map((p) => [p.codigo, p.id]));
  const duenoBarras = new Map(barras.map((b) => [b.codigo, b.producto.codigo]));

  const errores = [...lectura.errores];
  const filas: Preparado["filas"] = [];
  for (const f of lectura.filas) {
    let conflicto = false;
    for (const b of f.barras) {
      const dueno = duenoBarras.get(b);
      if (dueno !== undefined && dueno !== f.codigo) {
        errores.push({ fila: f.fila, mensaje: `El código de barras ${b} ya pertenece al producto ${dueno}.` });
        conflicto = true;
      }
    }
    if (conflicto) continue;
    const productoId = f.codigo ? porCodigo.get(f.codigo) : undefined;
    filas.push({ ...f, accion: productoId ? "actualizar" : "crear", productoId });
  }

  const nuevos = (valores: (string | undefined)[], existentes: string[]) => {
    const ya = new Set(existentes.map(minus));
    const out = new Map<string, string>();
    for (const v of valores) if (v && !ya.has(minus(v)) && !out.has(minus(v))) out.set(minus(v), v);
    return [...out.values()];
  };
  return {
    filas,
    errores: errores.sort((a, b) => a.fila - b.fila),
    columnasIgnoradas: lectura.columnasIgnoradas,
    categoriasNuevas: nuevos(filas.map((f) => f.categoria), cats.map((c) => c.nombre)),
    marcasNuevas: nuevos(filas.map((f) => f.marca), marcas.map((m) => m.nombre)),
    proveedoresNuevos: nuevos(filas.map((f) => f.proveedor), provs.map((p) => p.razonSocial)),
  };
}

export async function vistaPreviaImportacion(buffer: Buffer, nombreArchivo: string): Promise<VistaPreviaImportacion> {
  const p = await preparar(buffer, nombreArchivo);
  return {
    nuevos: p.filas.filter((f) => f.accion === "crear").length,
    actualizados: p.filas.filter((f) => f.accion === "actualizar").length,
    categoriasNuevas: p.categoriasNuevas,
    marcasNuevas: p.marcasNuevas,
    proveedoresNuevos: p.proveedoresNuevos,
    errores: p.errores,
    columnasIgnoradas: p.columnasIgnoradas,
    muestra: p.filas.slice(0, 10).map((f) => ({
      fila: f.fila,
      codigo: f.codigo ?? "(automático)",
      nombre: f.nombre,
      accion: f.accion,
      precio: f.precio ? formatoARS(f.precio) : undefined,
      costo: f.costo ? formatoARS(f.costo) : undefined,
      stock: f.stock ? formatoCantidad(f.stock) : undefined,
    })),
  };
}

async function obtenerOCrear(
  nombres: (string | undefined)[],
  existentes: { id: number; nombre: string }[],
  crear: (nombre: string) => Promise<{ id: number }>,
): Promise<Map<string, number>> {
  const mapa = new Map(existentes.map((e) => [minus(e.nombre), e.id]));
  for (const n of nombres) {
    if (n && !mapa.has(minus(n))) mapa.set(minus(n), (await crear(n)).id);
  }
  return mapa;
}

export interface ResultadoImportacion {
  creados: number;
  actualizados: number;
  omitidosPorError: number;
}

/**
 * Importa todo en una sola transacción: o se guarda todo o no se guarda nada.
 * Las filas con errores de validación se omiten (y se informan); no frenan al resto.
 */
export async function aplicarImportacion(
  buffer: Buffer,
  nombreArchivo: string,
  opciones: OpcionesImportacion,
  usuarioId: number,
): Promise<ResultadoImportacion> {
  const p = await preparar(buffer, nombreArchivo);
  let creados = 0;
  let actualizados = 0;

  await db.$transaction(
    async (tx: Prisma.TransactionClient) => {
      const catMapa = await obtenerOCrear(
        p.filas.map((f) => f.categoria),
        await tx.categoria.findMany({ select: { id: true, nombre: true } }),
        (nombre) => tx.categoria.create({ data: { nombre }, select: { id: true } }),
      );
      const marcaMapa = await obtenerOCrear(
        p.filas.map((f) => f.marca),
        await tx.marca.findMany({ select: { id: true, nombre: true } }),
        (nombre) => tx.marca.create({ data: { nombre }, select: { id: true } }),
      );
      const provMapa = await obtenerOCrear(
        p.filas.map((f) => f.proveedor),
        (await tx.proveedor.findMany({ select: { id: true, razonSocial: true } })).map((x) => ({ id: x.id, nombre: x.razonSocial })),
        (razonSocial) => tx.proveedor.create({ data: { razonSocial }, select: { id: true } }),
      );
      const listas = await tx.listaPrecio.findMany();
      const general = listas.find((l) => l.esGeneral);
      const listaPorNombre = new Map(listas.map((l) => [minus(l.nombre), l]));

      let siguiente = await siguienteCodigoNumerico(tx);

      for (const f of p.filas) {
        const datos = {
          nombre: f.nombre,
          unidad: f.unidad,
          alicuotaIva: f.iva,
          ...(f.categoria ? { categoriaId: catMapa.get(minus(f.categoria)) } : {}),
          ...(f.marca ? { marcaId: marcaMapa.get(minus(f.marca)) } : {}),
          ...(f.proveedor ? { proveedorId: provMapa.get(minus(f.proveedor)) } : {}),
          ...(f.costo ? { costo: f.costo } : {}),
          ...(f.stockMinimo ? { stockMinimo: f.stockMinimo } : {}),
        };

        let productoId: number;
        let recalcular = false;
        if (f.accion === "actualizar") {
          productoId = f.productoId!;
          const previo = await tx.producto.findUniqueOrThrow({ where: { id: productoId } });
          await tx.producto.update({ where: { id: productoId }, data: datos });
          if (f.costo && !previo.costo.equals(f.costo)) {
            recalcular = true;
            await registrarAuditoria(
              { usuarioId, accion: "cambio_costo", entidad: "producto", entidadId: productoId, anterior: { costo: previo.costo.toFixed(2) }, nuevo: { costo: f.costo.toFixed(2) } },
              tx,
            );
          }
          if (f.stock && opciones.actualizarStock) {
            const diff = f.stock.minus(previo.stockActual);
            if (!diff.isZero()) {
              await moverStock(tx, { productoId, cantidad: diff, tipo: "AJUSTE", usuarioId, motivo: "Importación desde archivo" });
              await registrarAuditoria(
                { usuarioId, accion: "ajuste_stock", entidad: "producto", entidadId: productoId, anterior: { stock: previo.stockActual.toString() }, nuevo: { stock: f.stock.toString() } },
                tx,
              );
            }
          }
          actualizados++;
        } else {
          const codigo = f.codigo ?? formatearCodigo(siguiente++);
          const creado = await tx.producto.create({ data: { ...datos, codigo }, select: { id: true } });
          productoId = creado.id;
          recalcular = true;
          if (f.stock && !f.stock.isZero()) {
            await moverStock(tx, { productoId, cantidad: f.stock, tipo: "INICIAL", usuarioId, motivo: "Stock inicial (importación)" });
          }
          creados++;
        }

        if (f.barras.length > 0) {
          await tx.codigoBarra.createMany({
            data: f.barras.map((codigo) => ({ codigo, productoId })),
            skipDuplicates: true,
          });
        }

        if (general && f.precio) {
          await fijarPrecio(tx, { productoId, listaId: general.id, precio: f.precio, fijo: true, usuarioId });
        }
        for (const extra of f.preciosExtra) {
          const lista = listaPorNombre.get(minus(extra.lista));
          if (lista) await fijarPrecio(tx, { productoId, listaId: lista.id, precio: extra.precio, fijo: true, usuarioId });
        }
        if (recalcular) await recalcularPreciosDeProducto(tx, productoId, usuarioId);
      }

      await registrarAuditoria(
        {
          usuarioId,
          accion: "importacion_productos",
          entidad: "producto",
          nuevo: { archivo: nombreArchivo, creados, actualizados, omitidos: new Set(p.errores.map((e) => e.fila)).size },
        },
        tx,
      );
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

  return { creados, actualizados, omitidosPorError: new Set(p.errores.map((e) => e.fila)).size };
}

