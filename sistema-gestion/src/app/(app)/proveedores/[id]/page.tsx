import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { formatoARS } from "@/lib/dinero";
import { formatoFechaHora } from "@/lib/fecha";
import { BotonEnviar, Campo, EncabezadoPagina, EnlaceBoton, Formulario, Input, Select, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { AnularConMotivo } from "@/components/anular-con-motivo";
import { anularPagoProveedorAccion, pagarProveedorAccion } from "../actions";
import { FormularioProveedor } from "../formulario-proveedor";

export const metadata = { title: "Proveedor" };

export default async function FichaProveedor({ params }: { params: Promise<{ id: string }> }) {
  await requerirPermisoPagina("editarProductos");
  const p = await db.proveedor.findUnique({ where: { id: Number((await params).id) || -1 } });
  if (!p) notFound();
  const [movs, medios, pagos] = await Promise.all([
    db.cuentaCorrienteProveedor.findMany({ where: { proveedorId: p.id }, orderBy: { id: "desc" }, take: 100, include: { usuario: true } }),
    db.medioPago.findMany({ where: { activo: true, tipo: { not: "CUENTA_CORRIENTE" } }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] }),
    db.pagoProveedor.findMany({ where: { proveedorId: p.id }, orderBy: { id: "desc" }, take: 20, include: { medioPago: true, usuario: true } }),
  ]);
  return (
    <div className="max-w-5xl space-y-4">
      <EncabezadoPagina titulo={p.razonSocial} acciones={<EnlaceBoton href="/proveedores">← Volver</EnlaceBoton>} />
      <Tarjeta>
        <FormularioProveedor
          proveedor={{ id: p.id, razonSocial: p.razonSocial, cuit: p.cuit ?? "", condicionIva: p.condicionIva, telefono: p.telefono ?? "", email: p.email ?? "", direccion: p.direccion ?? "", notas: p.notas ?? "", activo: p.activo }}
        />
      </Tarjeta>

      <div className="grid gap-4 md:grid-cols-3">
        <Tarjeta titulo="Saldo con el proveedor">
          <p className={`text-3xl font-bold ${p.saldo.gt(0) ? "text-red-700" : ""}`}>{formatoARS(p.saldo.abs())}</p>
          <p className="text-sm text-slate-600">{p.saldo.gt(0) ? "Le debemos" : p.saldo.isNegative() ? "A nuestro favor" : "Sin deuda"}</p>
        </Tarjeta>
        <Tarjeta titulo="Registrar un pago" className="md:col-span-2">
          <Formulario accion={pagarProveedorAccion} alExito="reiniciar" className="grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="proveedorId" value={p.id} />
            <Campo etiqueta="Monto" nombre="monto"><Input name="monto" inputMode="decimal" placeholder="0,00" /></Campo>
            <Campo etiqueta="Medio" nombre="medioPagoId"><Select name="medioPagoId">{medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</Select></Campo>
            <Campo etiqueta="Nota (opcional)" nombre="observaciones"><Input name="observaciones" /></Campo>
            <div className="sm:col-span-3"><BotonEnviar>Registrar pago</BotonEnviar><span className="ml-3 text-xs text-slate-500">Si es en efectivo, sale de tu caja abierta.</span></div>
          </Formulario>
        </Tarjeta>
      </div>

      <Tarjeta titulo="Cuenta corriente (últimos 100 movimientos)">
        {movs.length === 0 ? <p className="text-sm text-slate-500">Sin movimientos.</p> : (
          <Tabla>
            <thead><tr><Th>Fecha</Th><Th>Detalle</Th><Th>Usuario</Th><Th className="text-right">Compra / Pago</Th><Th className="text-right">Saldo</Th></tr></thead>
            <tbody>
              {movs.map((m) => (
                <tr key={m.id}>
                  <Td>{formatoFechaHora(m.creadoEn)}</Td>
                  <Td>{m.descripcion}</Td>
                  <Td>{m.usuario.nombre}</Td>
                  <Td className={m.monto.gt(0) ? "text-right text-red-700" : "text-right text-emerald-700"}>{m.monto.gt(0) ? "+" : "−"}{formatoARS(m.monto.abs())}</Td>
                  <Td className="text-right font-medium">{formatoARS(m.saldo)}</Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>

      {pagos.length > 0 && (
        <Tarjeta titulo="Pagos realizados">
          <ul className="divide-y divide-slate-100 text-sm">
            {pagos.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{formatoFechaHora(x.creadoEn)} · {x.medioPago.nombre} · {x.usuario.nombre}</span>
                <span className="flex items-center gap-3">
                  <b className={x.anuladoEn ? "text-slate-400 line-through" : ""}>{formatoARS(x.monto)}</b>
                  {x.anuladoEn ? <span className="text-xs text-red-700">Anulado: {x.motivoAnulacion}</span> : <AnularConMotivo accion={anularPagoProveedorAccion.bind(null, x.id)} aviso="Vuelve la deuda. Si fue en efectivo, el dinero vuelve a tu caja abierta." />}
                </span>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
    </div>
  );
}
