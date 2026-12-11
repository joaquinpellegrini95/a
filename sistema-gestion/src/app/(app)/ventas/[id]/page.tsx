import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { formatoARS, formatoCantidad } from "@/lib/dinero";
import { formatoFechaHora } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";
import { EncabezadoPagina, EnlaceBoton, Insignia, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { AnularVenta, DevolverItems } from "./acciones-venta";
import { CargarComprobante } from "./cargar-comprobante";

export const metadata = { title: "Venta" };

export default async function PaginaVenta({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nueva?: string; vuelto?: string; aviso?: string }> }) {
  const u = await requerirUsuario();
  const { id } = await params;
  const sp = await searchParams;
  const venta = await db.venta.findUnique({
    where: { id: Number(id) || -1 },
    include: { items: { orderBy: { id: "asc" } }, pagos: { include: { medioPago: true } }, usuario: true, cliente: true, anuladaPor: true, devoluciones: { include: { medioPago: true, usuario: true }, orderBy: { id: "asc" } }, presupuesto: true },
  });
  if (!venta) notFound();
  if (u.rol === "VENDEDOR" && venta.usuarioId !== u.id) notFound();
  const puedeAnular = puede(u.rol, "anularVentas");
  const anulada = venta.estado === "ANULADA";
  const aCuenta = venta.pagos.some((p) => p.medioPago.tipo === "CUENTA_CORRIENTE");
  const medios = await db.medioPago.findMany({ where: { activo: true, ...(aCuenta ? {} : { tipo: { not: "CUENTA_CORRIENTE" as const } }) }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] });
  const devolvibles = venta.items.map((i) => ({ id: i.id, descripcion: i.descripcion, pendiente: i.cantidad.minus(i.cantidadDevuelta).toString() })).filter((i) => Number(i.pendiente) > 0);
  const vuelto = sp.vuelto && Number(sp.vuelto) > 0 ? sp.vuelto : null;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <EncabezadoPagina
        titulo={`Venta N° ${formatoNumeroInterno(venta.numero)}`}
        descripcion={`${formatoFechaHora(venta.creadoEn)} · ${venta.usuario.nombre}${venta.cliente ? ` · Cliente: ${venta.cliente.nombre}` : ""}`}
        acciones={
          <div className="flex flex-wrap gap-2">
            <EnlaceBoton href={`/imprimir/venta/${venta.id}?formato=ticket`} variante="primario">Ticket 80 mm</EnlaceBoton>
            <EnlaceBoton href={`/imprimir/venta/${venta.id}?formato=a4`}>Imprimir A4</EnlaceBoton>
          </div>
        }
      />
      {sp.nueva && (
        <div role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-900">
          <p className="font-semibold">¡Venta registrada!</p>
          {vuelto && <p className="mt-1 text-2xl font-bold">Vuelto: {formatoARS(vuelto)}</p>}
          {sp.aviso && <p className="mt-1 text-sm text-amber-800">Atención: se vendió sin stock suficiente de {sp.aviso}. El stock quedó en negativo.</p>}
          <div className="mt-3"><EnlaceBoton href="/ventas/nueva" variante="primario">Nueva venta</EnlaceBoton></div>
        </div>
      )}
      {anulada && (
        <div className="rounded-xl bg-red-50 p-4 text-sm text-red-900">
          <p className="font-semibold">Venta anulada el {formatoFechaHora(venta.anuladaEn)} por {venta.anuladaPor?.nombre}.</p>
          <p>Motivo: {venta.motivoAnulacion}</p>
        </div>
      )}

      <Tarjeta>
        <Tabla>
          <thead><tr><Th>Producto</Th><Th className="text-right">Cant.</Th><Th className="text-right">Precio</Th><Th className="text-right">Importe</Th></tr></thead>
          <tbody>
            {venta.items.map((i) => (
              <tr key={i.id}>
                <Td>{i.descripcion}<span className="block text-xs text-slate-500">{i.codigo}{i.cantidadDevuelta.gt(0) && <> · devueltos {formatoCantidad(i.cantidadDevuelta)}</>}</span></Td>
                <Td className="text-right">{formatoCantidad(i.cantidad)}</Td>
                <Td className="text-right">{formatoARS(i.precioUnitario)}</Td>
                <Td className="text-right">{formatoARS(i.neto)}</Td>
              </tr>
            ))}
          </tbody>
        </Tabla>
        <dl className="mt-3 ml-auto max-w-xs space-y-1 text-sm">
          {(venta.descuento.gt(0) || venta.items.some((i) => i.descuentoLinea.gt(0))) && <div className="flex justify-between"><dt>Descuentos</dt><dd>−{formatoARS(venta.items.reduce((a, i) => a.plus(i.descuentoLinea), venta.descuento))}</dd></div>}
          {venta.recargo.gt(0) && <div className="flex justify-between"><dt>Recargos</dt><dd>{formatoARS(venta.recargo)}</dd></div>}
          {!venta.redondeo.isZero() && <div className="flex justify-between"><dt>Redondeo</dt><dd>{formatoARS(venta.redondeo)}</dd></div>}
          <div className="flex justify-between border-t border-slate-200 pt-1 text-lg font-bold"><dt>Total</dt><dd>{formatoARS(venta.total)}</dd></div>
        </dl>
      </Tarjeta>

      <Tarjeta titulo="Pagos">
        <ul className="divide-y divide-slate-100 text-sm">
          {venta.pagos.map((p) => (
            <li key={p.id} className="flex justify-between py-2">
              <span>{p.medioPago.nombre}{p.recargo.gt(0) && <span className="text-slate-500"> (incluye recargo {formatoARS(p.recargo)})</span>}</span>
              <span className="font-medium">{formatoARS(p.monto)}{p.vuelto.gt(0) && <span className="ml-2 text-xs text-slate-500">pagó con {formatoARS(p.entregado)}, vuelto {formatoARS(p.vuelto)}</span>}</span>
            </li>
          ))}
        </ul>
        {(venta.tipoComprobante || venta.numeroComprobante) && <p className="mt-2 text-sm text-slate-600">Comprobante emitido por fuera: {venta.tipoComprobante} {venta.puntoVenta}-{venta.numeroComprobante}</p>}
        {!venta.numeroComprobante && !anulada && puedeAnular && <CargarComprobante ventaId={venta.id} />}
        {venta.presupuesto && <p className="mt-2 text-sm text-slate-600">Viene del <Link className="text-marca-700 hover:underline" href={`/presupuestos/${venta.presupuesto.id}`}>presupuesto N° {formatoNumeroInterno(venta.presupuesto.numero)}</Link>.</p>}
      </Tarjeta>

      {venta.devoluciones.length > 0 && (
        <Tarjeta titulo="Devoluciones">
          <ul className="divide-y divide-slate-100 text-sm">
            {venta.devoluciones.map((d) => (
              <li key={d.id} className="flex justify-between py-2"><span>{formatoFechaHora(d.creadoEn)} · {d.usuario.nombre} · {d.motivo}</span><span className="font-medium">−{formatoARS(d.total)} ({d.medioPago.nombre})</span></li>
            ))}
          </ul>
        </Tarjeta>
      )}

      {puedeAnular && !anulada && (
        <Tarjeta titulo="Correcciones">
          <div className="space-y-3">
            <DevolverItems ventaId={venta.id} items={devolvibles} medios={medios.map((m) => ({ id: m.id, nombre: m.nombre }))} />
            <AnularVenta ventaId={venta.id} />
          </div>
        </Tarjeta>
      )}
      {anulada && <Insignia tono="rojo">Anulada</Insignia>}
    </div>
  );
}
