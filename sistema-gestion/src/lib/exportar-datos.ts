import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { formatoFechaHora } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";

const num = (v: { toString(): string } | null | undefined) => (v === null || v === undefined ? null : Number(v.toString()));

/**
 * Copia legible de todos los datos del negocio en un Excel (una hoja por tema).
 * Sirve para tener los datos a mano, no para restaurar: para restaurar está la copia de la base (scripts/backup.sh o Neon).
 */
export async function generarExcelDeDatos(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Sistema de gestión";
  const agregar = (nombre: string, columnas: string[], filas: (string | number | boolean | null)[][]) => {
    const h = wb.addWorksheet(nombre);
    h.addRow(columnas).font = { bold: true };
    for (const f of filas) h.addRow(f);
    h.columns.forEach((c) => (c.width = 18));
    h.views = [{ state: "frozen", ySplit: 1 }];
  };

  const [general] = await db.listaPrecio.findMany({ where: { esGeneral: true }, take: 1 });
  const productos = await db.producto.findMany({ orderBy: { codigo: "asc" }, include: { categoria: true, marca: true, proveedor: true, precios: general ? { where: { listaId: general.id } } : false } });
  agregar("Productos", ["Código", "Nombre", "Categoría", "Marca", "Proveedor", "Unidad", "Costo", "Precio", "Stock", "Stock mínimo", "Activo"],
    productos.map((p) => [p.codigo, p.nombre, p.categoria?.nombre ?? "", p.marca?.nombre ?? "", p.proveedor?.razonSocial ?? "", p.unidad, num(p.costo), num((p.precios as { precio: { toString(): string } }[] | undefined)?.[0]?.precio), num(p.stockActual), num(p.stockMinimo), p.activo]));

  const clientes = await db.cliente.findMany({ orderBy: { nombre: "asc" } });
  agregar("Clientes", ["Nombre", "Documento", "Teléfono", "Email", "Dirección", "Límite de crédito", "Saldo (lo que debe)", "Activo"],
    clientes.map((c) => [c.nombre, [c.tipoDocumento, c.documento].filter(Boolean).join(" "), c.telefono ?? "", c.email ?? "", c.direccion ?? "", num(c.limiteCredito), num(c.saldo), c.activo]));

  const proveedores = await db.proveedor.findMany({ orderBy: { razonSocial: "asc" } });
  agregar("Proveedores", ["Razón social", "CUIT", "Teléfono", "Email", "Saldo (lo que debemos)", "Activo"],
    proveedores.map((p) => [p.razonSocial, p.cuit ?? "", p.telefono ?? "", p.email ?? "", num(p.saldo), p.activo]));

  const ventas = await db.venta.findMany({ orderBy: { numero: "asc" }, include: { usuario: true, cliente: true, pagos: { include: { medioPago: true } }, devoluciones: true } });
  agregar("Ventas", ["N°", "Fecha", "Vendedor", "Cliente", "Estado", "Total", "Devuelto", "Medios de pago", "Comisión", "Comprobante", "Motivo de anulación"],
    ventas.map((v) => [formatoNumeroInterno(v.numero), formatoFechaHora(v.creadoEn), v.usuario.nombre, v.cliente?.nombre ?? "", v.estado, num(v.total), v.devoluciones.reduce((a, d) => a + Number(d.total), 0), v.pagos.map((p) => `${p.medioPago.nombre} ${p.monto}`).join(" + "), v.pagos.reduce((a, p) => a + Number(p.comision), 0), [v.tipoComprobante, v.puntoVenta, v.numeroComprobante].filter(Boolean).join(" "), v.motivoAnulacion ?? ""]));

  const items = await db.ventaItem.findMany({ orderBy: [{ ventaId: "asc" }, { id: "asc" }], include: { venta: true } });
  agregar("Detalle de ventas", ["Venta N°", "Fecha", "Código", "Producto", "Cantidad", "Precio unitario", "Total línea", "Costo unitario", "Cantidad devuelta"],
    items.map((i) => [formatoNumeroInterno(i.venta.numero), formatoFechaHora(i.venta.creadoEn), i.codigo, i.descripcion, num(i.cantidad), num(i.precioUnitario), num(i.neto), num(i.costoUnitario), num(i.cantidadDevuelta)]));

  const compras = await db.compra.findMany({ orderBy: { numero: "asc" }, include: { proveedor: true } });
  agregar("Compras", ["N°", "Fecha", "Proveedor", "Comprobante", "Estado", "Total"],
    compras.map((c) => [formatoNumeroInterno(c.numero), formatoFechaHora(c.creadoEn), c.proveedor.razonSocial, [c.tipoComprobante, c.numeroComprobante].filter(Boolean).join(" "), c.estado, num(c.total)]));

  const gastos = await db.gasto.findMany({ orderBy: [{ fecha: "asc" }, { id: "asc" }], include: { usuario: true } });
  agregar("Gastos", ["Fecha", "Categoría", "Detalle", "Monto", "Cargó", "Anulado", "Motivo de anulación"],
    gastos.map((g) => [g.fecha.toISOString().slice(0, 10), g.categoria, g.descripcion, num(g.monto), g.usuario.nombre, !!g.anuladoEn, g.motivoAnulacion ?? ""]));

  const movs = await db.movimientoCaja.findMany({ orderBy: { id: "asc" }, include: { medioPago: true, usuario: true } });
  agregar("Movimientos de caja", ["Fecha", "Caja", "Tipo", "Origen", "Medio", "Monto", "Categoría", "Detalle", "Usuario"],
    movs.map((m) => [formatoFechaHora(m.creadoEn), m.cajaId, m.tipo, m.origen, m.medioPago.nombre, num(m.monto), m.categoria ?? "", m.descripcion ?? "", m.usuario.nombre]));

  const cuentas = await db.cuentaCorrienteCliente.findMany({ orderBy: { id: "asc" }, include: { cliente: true } });
  agregar("Cuenta corriente clientes", ["Fecha", "Cliente", "Tipo", "Detalle", "Monto", "Saldo"],
    cuentas.map((m) => [formatoFechaHora(m.creadoEn), m.cliente.nombre, m.tipo, m.descripcion ?? "", num(m.monto), num(m.saldo)]));

  return Buffer.from(await wb.xlsx.writeBuffer());
}
