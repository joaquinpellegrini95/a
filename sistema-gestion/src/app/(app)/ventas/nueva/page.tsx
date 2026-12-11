import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { cajaAbiertaDe } from "@/lib/caja";
import { estadoPresupuestoVisible } from "@/lib/ventas";
import { EncabezadoPagina, EnlaceBoton } from "@/components/ui";
import { NuevaVenta, type ItemCarrito } from "./nueva-venta";
import { datosVenta } from "./datos";

export const metadata = { title: "Nueva venta" };

export default async function PaginaNuevaVenta({ searchParams }: { searchParams: Promise<{ presupuesto?: string }> }) {
  const u = await requerirPermisoPagina("vender");
  const sp = await searchParams;
  const caja = await cajaAbiertaDe(u.id);
  if (!caja) {
    return (
      <div className="mx-auto max-w-lg">
        <EncabezadoPagina titulo="Nueva venta" />
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-semibold">Primero tenés que abrir tu caja.</p>
          <p className="mt-1">Cada venta queda registrada en la caja del que la cobra. Abrila con el efectivo con el que arrancás el día.</p>
          <div className="mt-3"><EnlaceBoton href="/caja" variante="primario">Ir a Caja</EnlaceBoton></div>
        </div>
      </div>
    );
  }
  const datos = await datosVenta();

  let presupuesto: React.ComponentProps<typeof NuevaVenta>["presupuesto"];
  if (sp.presupuesto) {
    const p = await db.presupuesto.findUnique({ where: { id: Number(sp.presupuesto) || -1 }, include: { items: { orderBy: { id: "asc" }, include: { producto: true } } } });
    if (!p) notFound();
    if (estadoPresupuestoVisible(p) !== "VIGENTE") {
      return (
        <div className="mx-auto max-w-lg">
          <EncabezadoPagina titulo="Convertir presupuesto" />
          <p className="rounded-xl bg-amber-50 p-5 text-sm text-amber-900">Este presupuesto está {estadoPresupuestoVisible(p).toLowerCase()} y ya no se puede convertir en venta.</p>
        </div>
      );
    }
    const items: ItemCarrito[] = p.items.map((i) => ({
      productoId: i.productoId,
      codigo: i.codigo,
      nombre: i.descripcion,
      unidad: i.producto.unidad,
      precio: i.precioUnitario.toFixed(2),
      stock: i.producto.stockActual.toString(),
      cantidad: i.cantidad.toString(),
      descValor: "",
    }));
    presupuesto = { id: p.id, numero: p.numero, clienteNombre: p.clienteNombre, descuento: p.descuento.toFixed(2), items };
  }

  return (
    <>
      <EncabezadoPagina titulo={presupuesto ? "Convertir presupuesto en venta" : "Nueva venta"} />
      <NuevaVenta modo="venta" rol={u.rol} {...datos} presupuesto={presupuesto} />
    </>
  );
}
