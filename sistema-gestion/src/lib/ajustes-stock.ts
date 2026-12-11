import { db } from "@/lib/db";
import { D, type Numerico } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/errores";
import { registrarAuditoria } from "@/lib/auditoria";
import { moverStock } from "@/lib/stock";

import { MOTIVOS_AJUSTE } from "@/lib/ajustes-stock-motivos";

export { MOTIVOS_AJUSTE };

/**
 * Ajuste manual de stock con motivo obligatorio (regla de auditoría: guarda valor anterior y nuevo).
 * - SUMAR / RESTAR: mueve la cantidad indicada.
 * - FIJAR: el usuario cuenta y carga el stock real; el sistema calcula la diferencia.
 */
export async function ajustarStock(a: { productoId: number; modo: "SUMAR" | "RESTAR" | "FIJAR"; cantidad: Numerico; motivo: string; detalle?: string | null; usuarioId: number }) {
  if (!(MOTIVOS_AJUSTE as readonly string[]).includes(a.motivo)) throw new ErrorNegocio("Elegí el motivo del ajuste.", { motivo: "Obligatorio." });
  if (a.motivo === "Otro" && !(a.detalle ?? "").trim()) throw new ErrorNegocio("Explicá el motivo en el detalle.", { detalle: "Obligatorio con «Otro»." });
  const cant = D(a.cantidad);
  if (cant.decimalPlaces() > 3) throw new ErrorNegocio("La cantidad admite hasta 3 decimales.", { cantidad: "Máximo 3 decimales." });
  if (a.modo !== "FIJAR" && cant.lte(0)) throw new ErrorNegocio("La cantidad tiene que ser mayor a cero.", { cantidad: "Mayor a cero." });
  if (a.modo === "FIJAR" && cant.isNegative()) throw new ErrorNegocio("El stock contado no puede ser negativo.", { cantidad: "No puede ser negativo." });

  return db.$transaction(async (tx) => {
    const p = await tx.producto.findUnique({ where: { id: a.productoId } });
    if (!p) throw new ErrorNegocio("El producto no existe.");
    if (a.modo !== "FIJAR" && p.unidad === "UNIDAD" && !cant.isInteger()) throw new ErrorNegocio(`"${p.nombre}" se maneja por unidad: la cantidad tiene que ser entera.`, { cantidad: "Tiene que ser entera." });
    const delta = a.modo === "SUMAR" ? cant : a.modo === "RESTAR" ? cant.neg() : cant.minus(p.stockActual);
    if (delta.isZero()) throw new ErrorNegocio("El stock ya es ese: no hay nada que ajustar.");
    const motivoTexto = a.detalle?.trim() ? `${a.motivo}: ${a.detalle.trim()}` : a.motivo;
    const mov = await moverStock(tx, { productoId: p.id, cantidad: delta, tipo: "AJUSTE", usuarioId: a.usuarioId, motivo: motivoTexto });
    await registrarAuditoria({ usuarioId: a.usuarioId, accion: "ajuste_stock", entidad: "producto", entidadId: p.id, anterior: { stock: p.stockActual.toString() }, nuevo: { stock: mov.saldo.toString(), motivo: motivoTexto } }, tx);
    return { saldo: mov.saldo.toString(), delta: delta.toString() };
  });
}
