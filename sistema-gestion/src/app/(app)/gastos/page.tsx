import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { cajaAbiertaDe } from "@/lib/caja";
import { AnularConMotivo } from "@/components/anular-con-motivo";
import { EncabezadoPagina, Insignia, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { formatoARS } from "@/lib/dinero";
import { formatoFecha, hoyAR } from "@/lib/fecha";
import { ETIQUETA_CATEGORIA_GASTO } from "@/lib/gastos-categorias";
import { normalizarPeriodo, totalGastos } from "@/lib/reportes";
import { FormularioGasto } from "./formulario-gasto";
import { anularGastoAccion } from "./actions";

export const metadata = { title: "Gastos" };
export const dynamic = "force-dynamic";

export default async function Gastos({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  const u = await requerirPermisoPagina("verCostos");
  const sp = await searchParams;
  const { desde, hasta } = normalizarPeriodo(sp.desde, sp.hasta);
  const [caja, gastos, total] = await Promise.all([
    cajaAbiertaDe(u.id),
    db.gasto.findMany({ where: { fecha: { gte: new Date(`${desde}T00:00:00Z`), lte: new Date(`${hasta}T00:00:00Z`) } }, orderBy: [{ fecha: "desc" }, { id: "desc" }], include: { usuario: true }, take: 300 }),
    totalGastos(desde, hasta),
  ]);
  return (
    <div className="max-w-5xl space-y-4">
      <EncabezadoPagina titulo="Gastos" descripcion="Alquiler, servicios, sueldos, impuestos y otros gastos. Se descuentan en el reporte de ganancia." />
      <Tarjeta titulo="Nuevo gasto">
        <FormularioGasto hoy={hoyAR()} hayCaja={!!caja} />
      </Tarjeta>
      <Tarjeta
        titulo={`Gastos del ${formatoFecha(`${desde}T12:00:00Z`)} al ${formatoFecha(`${hasta}T12:00:00Z`)}`}
        acciones={<span className="text-sm font-semibold">Total: {formatoARS(total)}</span>}
      >
        <form method="get" className="mb-3 flex flex-wrap items-end gap-2 text-sm">
          <label>Desde <input type="date" name="desde" defaultValue={desde} className="rounded border border-slate-300 px-2 py-1" /></label>
          <label>Hasta <input type="date" name="hasta" defaultValue={hasta} className="rounded border border-slate-300 px-2 py-1" /></label>
          <button type="submit" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50">Ver</button>
        </form>
        {gastos.length === 0 ? (
          <p className="text-sm text-slate-500">No hay gastos en este período.</p>
        ) : (
          <Tabla>
            <thead><tr><Th>Fecha</Th><Th>Categoría</Th><Th>Detalle</Th><Th>Cargó</Th><Th className="text-right">Monto</Th><Th /></tr></thead>
            <tbody>
              {gastos.map((g) => (
                <tr key={g.id} className={g.anuladoEn ? "text-slate-400 line-through" : ""}>
                  <Td>{formatoFecha(`${g.fecha.toISOString().slice(0, 10)}T12:00:00Z`)}</Td>
                  <Td>{ETIQUETA_CATEGORIA_GASTO[g.categoria]}</Td>
                  <Td>{g.descripcion}{g.cajaId && <span className="ml-2 no-underline"><Insignia>de la caja</Insignia></span>}</Td>
                  <Td>{g.usuario.nombre}</Td>
                  <Td className="text-right tabular-nums">{formatoARS(g.monto)}</Td>
                  <Td className="text-right no-underline">
                    {g.anuladoEn ? <Insignia tono="rojo">Anulado</Insignia> : <AnularConMotivo accion={anularGastoAccion.bind(null, g.id)} aviso={g.cajaId ? "El efectivo vuelve a tu caja abierta." : undefined} />}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </div>
  );
}
