import { db } from "@/lib/db";

export async function datosVenta() {
  const [config, medios] = await Promise.all([
    db.configuracion.findUniqueOrThrow({ where: { id: 1 } }),
    db.medioPago.findMany({ where: { activo: true, tipo: { not: "CUENTA_CORRIENTE" } }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] }),
  ]);
  return {
    medios: medios.map((m) => ({ id: m.id, nombre: m.nombre, tipo: m.tipo, recargo: m.recargoPorcentaje.toString() })),
    config: {
      permitirDescuentos: config.permitirDescuentos,
      limiteDescuento: config.limiteDescuentoVendedor.toString(),
      redondeoEfectivo: config.redondeoEfectivo.toString(),
      bloquearSinStock: !config.permitirStockNegativo,
      diasPresupuesto: config.diasVencimientoPresupuesto,
    },
  };
}

