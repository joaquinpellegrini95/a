import { db } from "@/lib/db";
import { fechaDeudaMasAntigua } from "@/lib/cuenta-corriente";
import { D } from "@/lib/dinero";

/** Clientes con deuda, con la fecha del cargo más viejo todavía impago. */
export async function listarDeudores() {
  const clientes = await db.cliente.findMany({ where: { saldo: { gt: 0 } }, include: { movimientos: { where: { tipo: "CARGO" }, select: { monto: true, creadoEn: true } } } });
  return clientes.map((c) => ({ id: c.id, nombre: c.nombre, telefono: c.telefono, saldo: c.saldo, desde: fechaDeudaMasAntigua(c.saldo, c.movimientos) }));
}

export const totalDeuda = (l: { saldo: ReturnType<typeof D> }[]) => l.reduce((a, c) => a.plus(c.saldo), D(0));
