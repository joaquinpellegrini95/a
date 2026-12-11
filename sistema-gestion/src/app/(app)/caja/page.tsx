import Link from "next/link";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { cajaAbiertaDe, resumenCaja } from "@/lib/caja";
import { formatoARS } from "@/lib/dinero";
import { formatoFechaHora } from "@/lib/fecha";
import { BotonEnviar, Campo, EncabezadoPagina, Formulario, Input, Insignia, Select, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { abrirCajaAccion, cerrarCajaAccion, movimientoManualAccion } from "./actions";

export const metadata = { title: "Caja" };

const CATEGORIAS = ["Retiro de efectivo", "Gasto del negocio", "Pago a proveedor", "Ingreso varios", "Otro"];

export default async function PaginaCaja() {
  const u = await requerirUsuario();
  const caja = await cajaAbiertaDe(u.id);
  const historial = await db.caja.findMany({
    where: { cerradaEn: { not: null }, ...(puede(u.rol, "verReportes") && u.rol !== "VENDEDOR" ? {} : { usuarioId: u.id }) },
    orderBy: { cerradaEn: "desc" },
    take: 15,
    include: { usuario: true },
  });

  const bloqueHistorial = (
    <Tarjeta titulo="Cajas cerradas">
      {historial.length === 0 ? (
        <p className="text-sm text-slate-500">Todavía no hay cajas cerradas.</p>
      ) : (
        <Tabla>
          <thead><tr><Th>Apertura</Th><Th>Cierre</Th><Th>Usuario</Th><Th className="text-right">Diferencia</Th><Th /></tr></thead>
          <tbody>
            {historial.map((c) => (
              <tr key={c.id}>
                <Td>{formatoFechaHora(c.abiertaEn)}</Td>
                <Td>{formatoFechaHora(c.cerradaEn)}</Td>
                <Td>{c.usuario.nombre}</Td>
                <Td className="text-right">{c.diferencia && !c.diferencia.isZero() ? <Insignia tono="rojo">{formatoARS(c.diferencia)}</Insignia> : <Insignia tono="verde">Sin diferencia</Insignia>}</Td>
                <Td className="text-right"><Link className="text-marca-700 hover:underline" href={`/caja/${c.id}`}>Ver</Link></Td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </Tarjeta>
  );

  if (!caja) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <EncabezadoPagina titulo="Caja" descripcion="Abrí tu caja para empezar a vender." />
        <Tarjeta titulo="Abrir caja">
          <Formulario accion={abrirCajaAccion} className="space-y-3">
            <Campo etiqueta="Efectivo con el que arrancás (monto inicial)" nombre="montoInicial" ayuda="Lo que hay en el cajón al empezar. Si no hay nada, dejá 0.">
              <Input name="montoInicial" inputMode="decimal" defaultValue="0" />
            </Campo>
            <BotonEnviar>Abrir caja</BotonEnviar>
          </Formulario>
        </Tarjeta>
        {bloqueHistorial}
      </div>
    );
  }

  const [resumen, movimientos, medios] = await Promise.all([
    resumenCaja(caja.id),
    db.movimientoCaja.findMany({ where: { cajaId: caja.id }, orderBy: { creadoEn: "desc" }, include: { medioPago: true, venta: true } }),
    db.medioPago.findMany({ where: { activo: true, tipo: { not: "CUENTA_CORRIENTE" } }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] }),
  ]);

  const ORIGEN: Record<string, string> = { VENTA: "Venta", ANULACION_VENTA: "Anulación de venta", DEVOLUCION: "Devolución", MANUAL: "Manual" };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <EncabezadoPagina titulo="Caja" descripcion={`Abierta el ${formatoFechaHora(caja.abiertaEn)} con ${formatoARS(caja.montoInicial)} de efectivo inicial.`} />

      <Tarjeta titulo="Lo que tiene que haber ahora">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {resumen.medios.map((m) => (
            <div key={m.medioPagoId} className="rounded-lg border border-slate-200 p-3">
              <p className="text-sm text-slate-600">{m.nombre}</p>
              <p className="text-xl font-bold">{formatoARS(m.esperado)}</p>
              <p className="text-xs text-slate-500">
                {m.inicial.gt(0) && <>inicial {formatoARS(m.inicial)} · </>}ingresos {formatoARS(m.ingresos)} · egresos {formatoARS(m.egresos)}
              </p>
            </div>
          ))}
        </div>
      </Tarjeta>

      <div className="grid gap-4 md:grid-cols-2">
        <Tarjeta titulo="Ingreso o egreso manual">
          <Formulario accion={movimientoManualAccion} alExito="reiniciar" className="space-y-3">
            <Campo etiqueta="Tipo" nombre="tipo">
              <Select name="tipo" defaultValue="EGRESO"><option value="EGRESO">Sale plata (egreso)</option><option value="INGRESO">Entra plata (ingreso)</option></Select>
            </Campo>
            <Campo etiqueta="Medio" nombre="medioPagoId">
              <Select name="medioPagoId">{medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</Select>
            </Campo>
            <Campo etiqueta="Categoría" nombre="categoria">
              <Select name="categoria">{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</Select>
            </Campo>
            <Campo etiqueta="Monto" nombre="monto"><Input name="monto" inputMode="decimal" /></Campo>
            <Campo etiqueta="Descripción" nombre="descripcion"><Input name="descripcion" placeholder="Ej.: compra de bolsas" /></Campo>
            <BotonEnviar>Registrar movimiento</BotonEnviar>
          </Formulario>
        </Tarjeta>

        <Tarjeta titulo="Cerrar caja">
          <p className="mb-3 text-sm text-slate-600">Contá el efectivo del cajón e ingresalo. El sistema calcula la diferencia con lo esperado: <b>{formatoARS(resumen.esperadoEfectivo)}</b>.</p>
          <Formulario accion={cerrarCajaAccion} className="space-y-3">
            <Campo etiqueta="Efectivo contado" nombre="contadoEfectivo"><Input name="contadoEfectivo" inputMode="decimal" /></Campo>
            <Campo etiqueta="Observaciones (opcional)" nombre="observaciones"><Input name="observaciones" /></Campo>
            <BotonEnviar variante="peligro">Cerrar caja</BotonEnviar>
          </Formulario>
        </Tarjeta>
      </div>

      <Tarjeta titulo={`Movimientos (${movimientos.length})`}>
        {movimientos.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay movimientos.</p>
        ) : (
          <Tabla>
            <thead><tr><Th>Hora</Th><Th>Origen</Th><Th>Medio</Th><Th>Detalle</Th><Th className="text-right">Monto</Th></tr></thead>
            <tbody>
              {movimientos.map((m) => (
                <tr key={m.id}>
                  <Td>{formatoFechaHora(m.creadoEn)}</Td>
                  <Td>{ORIGEN[m.origen]}</Td>
                  <Td>{m.medioPago.nombre}</Td>
                  <Td>{m.venta ? <Link className="text-marca-700 hover:underline" href={`/ventas/${m.ventaId}`}>Venta N° {String(m.venta.numero).padStart(8, "0")}</Link> : [m.categoria, m.descripcion].filter(Boolean).join(" · ")}</Td>
                  <Td className={m.tipo === "INGRESO" ? "text-right text-emerald-700" : "text-right text-red-700"}>{m.tipo === "INGRESO" ? "+" : "−"}{formatoARS(m.monto)}</Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
      {bloqueHistorial}
    </div>
  );
}
