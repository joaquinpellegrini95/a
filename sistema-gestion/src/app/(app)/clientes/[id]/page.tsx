import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { fechaDeudaMasAntigua } from "@/lib/cuenta-corriente";
import { formatoARS } from "@/lib/dinero";
import { formatoFecha, formatoFechaHora } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";
import { BotonEnviar, Campo, EncabezadoPagina, EnlaceBoton, Formulario, Input, Select, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { AnularConMotivo } from "@/components/anular-con-motivo";
import { FormularioCliente } from "../formulario-cliente";
import { anularPagoClienteAccion, registrarPagoAccion } from "../actions";
import Link from "next/link";

export const metadata = { title: "Cliente" };

export default async function FichaCliente({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ creado?: string }> }) {
  const u = await requerirPermisoPagina("vender");
  const c = await db.cliente.findUnique({ where: { id: Number((await params).id) || -1 } });
  if (!c) notFound();
  const creado = (await searchParams).creado;
  const gestion = puede(u.rol, "editarProductos");
  const [movs, medios, pagos] = await Promise.all([
    db.cuentaCorrienteCliente.findMany({ where: { clienteId: c.id }, orderBy: { id: "desc" }, take: 100, include: { venta: true, usuario: true } }),
    db.medioPago.findMany({ where: { activo: true, tipo: { not: "CUENTA_CORRIENTE" } }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] }),
    db.pagoCliente.findMany({ where: { clienteId: c.id }, orderBy: { id: "desc" }, take: 20, include: { medioPago: true, usuario: true } }),
  ]);
  const cargos = await db.cuentaCorrienteCliente.findMany({ where: { clienteId: c.id, tipo: "CARGO" }, select: { monto: true, creadoEn: true } });
  const desde = fechaDeudaMasAntigua(c.saldo, cargos);
  const puedeAnular = puede(u.rol, "anularVentas");

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <EncabezadoPagina
        titulo={c.nombre}
        descripcion={c.documento ? `${c.tipoDocumento ?? "Documento"} ${c.documento}` : undefined}
        acciones={<><EnlaceBoton href="/clientes">← Clientes</EnlaceBoton><EnlaceBoton href={`/imprimir/cliente/${c.id}`} variante="primario">Resumen de cuenta</EnlaceBoton></>}
      />
      {creado && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Cliente creado.</p>}

      <div className="grid gap-4 md:grid-cols-3">
        <Tarjeta titulo="Saldo">
          <p className={`text-3xl font-bold ${c.saldo.gt(0) ? "text-red-700" : "text-slate-900"}`}>{formatoARS(c.saldo.abs())}</p>
          <p className="text-sm text-slate-600">{c.saldo.gt(0) ? `Debe${desde ? ` desde el ${formatoFecha(desde)}` : ""}` : c.saldo.isNegative() ? "A favor del cliente" : "Sin deuda"}</p>
          <p className="mt-1 text-xs text-slate-500">Límite de crédito: {c.limiteCredito ? formatoARS(c.limiteCredito) : c.limiteCredito === null ? "sin límite" : "no puede comprar a cuenta"}</p>
        </Tarjeta>
        <Tarjeta titulo="Registrar un pago" className="md:col-span-2">
          <Formulario accion={registrarPagoAccion} alExito="reiniciar" className="grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="clienteId" value={c.id} />
            <Campo etiqueta="Monto" nombre="monto"><Input name="monto" inputMode="decimal" placeholder="0,00" /></Campo>
            <Campo etiqueta="Medio" nombre="medioPagoId"><Select name="medioPagoId">{medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</Select></Campo>
            <Campo etiqueta="Nota (opcional)" nombre="observaciones"><Input name="observaciones" /></Campo>
            <div className="sm:col-span-3"><BotonEnviar>Registrar pago</BotonEnviar><span className="ml-3 text-xs text-slate-500">Entra a tu caja abierta.</span></div>
          </Formulario>
        </Tarjeta>
      </div>

      <Tarjeta titulo="Cuenta corriente (últimos 100 movimientos)">
        {movs.length === 0 ? (
          <p className="text-sm text-slate-500">Sin movimientos.</p>
        ) : (
          <Tabla>
            <thead><tr><Th>Fecha</Th><Th>Detalle</Th><Th>Usuario</Th><Th className="text-right">Debe / Haber</Th><Th className="text-right">Saldo</Th></tr></thead>
            <tbody>
              {movs.map((m) => (
                <tr key={m.id}>
                  <Td>{formatoFechaHora(m.creadoEn)}</Td>
                  <Td>{m.venta ? <Link className="text-marca-700 hover:underline" href={`/ventas/${m.ventaId}`}>{m.descripcion}</Link> : m.descripcion}</Td>
                  <Td>{m.usuario.nombre}</Td>
                  <Td className={m.monto.gt(0) ? "text-right text-red-700" : "text-right text-emerald-700"}>{m.monto.gt(0) ? "+" : "−"}{formatoARS(m.monto.abs())}</Td>
                  <Td className="text-right font-medium">{formatoARS(m.saldo)}</Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>

      {pagos.length > 0 && puedeAnular && (
        <Tarjeta titulo="Pagos recibidos">
          <ul className="divide-y divide-slate-100 text-sm">
            {pagos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{formatoFechaHora(p.creadoEn)} · {p.medioPago.nombre} · {p.usuario.nombre}</span>
                <span className="flex items-center gap-3">
                  <b className={p.anuladoEn ? "text-slate-400 line-through" : ""}>{formatoARS(p.monto)}</b>
                  {p.anuladoEn ? <span className="text-xs text-red-700">Anulado: {p.motivoAnulacion}</span> : <AnularConMotivo accion={anularPagoClienteAccion.bind(null, p.id)} aviso="Vuelve la deuda y el dinero sale de tu caja abierta." />}
                </span>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      {gestion && (
        <Tarjeta titulo="Datos del cliente">
          <FormularioCliente
            puedeLimite
            cliente={{ id: c.id, nombre: c.nombre, tipoDocumento: c.tipoDocumento ?? "", documento: c.documento ?? "", condicionIva: c.condicionIva, telefono: c.telefono ?? "", email: c.email ?? "", direccion: c.direccion ?? "", limiteCredito: c.limiteCredito?.toFixed(2) ?? "", notas: c.notas ?? "", activo: c.activo }}
          />
        </Tarjeta>
      )}
    </div>
  );
}
