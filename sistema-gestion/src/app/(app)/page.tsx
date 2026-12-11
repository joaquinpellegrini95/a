import Link from "next/link";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { EncabezadoPagina, Insignia, Tarjeta } from "@/components/ui";
import { formatoARS, formatoCantidad } from "@/lib/dinero";
import { hoyAR, rangoDiaAR } from "@/lib/fecha";
import { cajaAbiertaDe } from "@/lib/caja";
import { listarDeudores, totalDeuda } from "@/lib/deudores";
import { tablero } from "@/lib/reportes";

export const metadata = { title: "Inicio" };

export default async function Inicio({ searchParams }: { searchParams: Promise<{ sin_permiso?: string }> }) {
  const u = await requerirUsuario();
  const { sin_permiso } = await searchParams;

  const rango = rangoDiaAR(hoyAR());
  const [caja, ventasHoy] = await Promise.all([
    cajaAbiertaDe(u.id),
    db.venta.aggregate({ where: { estado: "CONFIRMADA", creadoEn: { gte: rango.desde, lt: rango.hasta }, ...(u.rol === "VENDEDOR" ? { usuarioId: u.id } : {}) }, _sum: { total: true }, _count: true }),
  ]);
  const deudores = puede(u.rol, "editarProductos") ? await listarDeudores() : null;
  const t = puede(u.rol, "verCostos") ? await tablero() : null;
  const [productos, bajoStock, usuarios] = await Promise.all([
    db.producto.count({ where: { activo: true } }),
    db.$queryRaw<{ id: number; codigo: string; nombre: string; stockActual: string; stockMinimo: string }[]>`
      SELECT id, codigo, nombre, "stockActual"::text, "stockMinimo"::text FROM productos
      WHERE activo = true AND "stockActual" < "stockMinimo" ORDER BY ("stockMinimo" - "stockActual") DESC LIMIT 8`,
    puede(u.rol, "gestionarUsuariosYConfiguracion") ? db.usuario.count({ where: { activo: true } }) : Promise.resolve(null),
  ]);

  return (
    <>
      <EncabezadoPagina titulo={`Hola, ${u.nombre.split(" ")[0]}`} descripcion="Resumen del día." />
      {sin_permiso && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Tu rol no tiene permiso para entrar a esa sección.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Tarjeta titulo="Caja">
          {caja ? (
            <>
              <p className="text-lg font-semibold text-emerald-700">Abierta</p>
              <Link href="/caja" className="text-sm text-marca-700 hover:underline">Ver caja o cerrarla</Link>
            </>
          ) : (
            <>
              <p className="text-lg font-semibold text-amber-700">Cerrada</p>
              <Link href="/caja" className="text-sm text-marca-700 hover:underline">Abrir caja para vender</Link>
            </>
          )}
        </Tarjeta>
        <Tarjeta titulo={u.rol === "VENDEDOR" ? "Tus ventas de hoy" : "Ventas de hoy"}>
          <p className="text-3xl font-bold">{formatoARS(ventasHoy._sum.total ?? 0)}</p>
          <p className="text-sm text-slate-600">{ventasHoy._count} {ventasHoy._count === 1 ? "venta" : "ventas"} · <Link href="/ventas" className="text-marca-700 hover:underline">ver detalle</Link></p>
        </Tarjeta>
        {t && (
          <>
            <Tarjeta titulo="Ventas del mes">
              <p className="text-3xl font-bold">{formatoARS(t.mes.neto)}</p>
              <p className="text-sm text-slate-600">
                {t.mes.cantidad} {t.mes.cantidad === 1 ? "venta" : "ventas"} · ticket promedio {formatoARS(t.ticketPromedioMes)}
              </p>
              <p className="mt-1 text-sm">
                {t.variacionPct === null ? (
                  <span className="text-slate-500">Sin ventas el mes pasado para comparar.</span>
                ) : (
                  <span className={Number(t.variacionPct) >= 0 ? "text-emerald-700" : "text-red-700"}>
                    {Number(t.variacionPct) >= 0 ? "▲" : "▼"} {Math.abs(Number(t.variacionPct)).toLocaleString("es-AR")} % vs. el mismo tramo del mes pasado ({formatoARS(t.mesAnteriorParejo.neto)})
                  </span>
                )}
              </p>
            </Tarjeta>
            <Tarjeta titulo="Ganancia del mes">
              <p className="text-3xl font-bold">{formatoARS(t.gananciaMes)}</p>
              <p className="text-sm text-slate-600">Ventas − costo − comisiones. <Link href="/reportes/ganancia" className="text-marca-700 hover:underline">Ver detalle</Link></p>
            </Tarjeta>
          </>
        )}
        <Tarjeta titulo="Vender">
          <Link href="/ventas/nueva" className="inline-block rounded-lg bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-700">Nueva venta</Link>
        </Tarjeta>
        {deudores && (
          <Tarjeta titulo="Clientes que deben">
            <p className="text-3xl font-bold">{formatoARS(totalDeuda(deudores))}</p>
            <p className="text-sm text-slate-600">{deudores.length} {deudores.length === 1 ? "cliente" : "clientes"} · <Link href="/clientes/deudores" className="text-marca-700 hover:underline">ver deudores</Link></p>
          </Tarjeta>
        )}
        <Tarjeta titulo="Productos activos">
          <p className="text-3xl font-bold">{productos}</p>
          <Link href="/productos" className="text-sm text-marca-700 hover:underline">Ver productos</Link>
        </Tarjeta>
        {usuarios !== null && (
          <Tarjeta titulo="Usuarios activos">
            <p className="text-3xl font-bold">{usuarios}</p>
            <Link href="/configuracion/usuarios" className="text-sm text-marca-700 hover:underline">Administrar usuarios</Link>
          </Tarjeta>
        )}
        <Tarjeta titulo="Productos bajo el stock mínimo" className="sm:col-span-2 lg:col-span-1">
          {bajoStock.length === 0 ? (
            <p className="text-sm text-slate-600">Todo en orden: ningún producto está por debajo del mínimo.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {bajoStock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <Link href={`/productos/${p.id}`} className="truncate hover:underline">{p.nombre}</Link>
                  <Insignia tono="rojo">{formatoCantidad(p.stockActual)} / {formatoCantidad(p.stockMinimo)}</Insignia>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </>
  );
}
