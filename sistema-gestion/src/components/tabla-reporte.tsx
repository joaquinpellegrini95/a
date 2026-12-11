import { Tabla, Td, Th } from "@/components/ui";
import { cn } from "@/lib/utils";
import { formatearValor, totalesDe, type ResultadoReporte, type TipoColumna } from "@/lib/reportes";

const DERECHA: TipoColumna[] = ["dinero", "numero", "cantidad", "porcentaje"];

export function ResumenReporte({ r, claro = false }: { r: ResultadoReporte; claro?: boolean }) {
  if (r.resumen.length === 0) return null;
  return (
    <dl className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", claro ? "mb-3" : "mb-4")}>
      {r.resumen.map((s) => (
        <div key={s.etiqueta} className={cn("rounded-xl border px-4 py-3", claro ? "border-slate-300" : "border-slate-200 bg-white")}>
          <dt className="text-xs uppercase tracking-wide text-slate-500">{s.etiqueta}</dt>
          <dd className="text-xl font-bold text-slate-900">{formatearValor(s.valor, s.tipo)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Tabla de un reporte con su fila de totales. Sirve para la pantalla y para la impresión. */
export function TablaReporte({ r }: { r: ResultadoReporte }) {
  const totales = totalesDe(r);
  const hayTotales = Object.keys(totales).length > 0 && r.filas.length > 0;
  if (r.filas.length === 0) return <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">No hay datos para este período.</p>;
  return (
    <Tabla className="rounded-xl border border-slate-200 bg-white">
      <thead>
        <tr>
          {r.columnas.map((c) => (
            <Th key={c.clave} className={DERECHA.includes(c.tipo) ? "text-right" : undefined}>{c.titulo}</Th>
          ))}
        </tr>
      </thead>
      <tbody>
        {r.filas.map((f, i) => (
          <tr key={i}>
            {r.columnas.map((c) => (
              <Td key={c.clave} className={cn(DERECHA.includes(c.tipo) && "text-right tabular-nums")}>{formatearValor(f[c.clave] ?? null, c.tipo)}</Td>
            ))}
          </tr>
        ))}
      </tbody>
      {hayTotales && (
        <tfoot>
          <tr className="bg-slate-50 font-semibold">
            {r.columnas.map((c, i) => (
              <Td key={c.clave} className={cn(DERECHA.includes(c.tipo) && "text-right tabular-nums")}>
                {c.clave in totales ? formatearValor(totales[c.clave], c.tipo) : i === 0 ? "Total" : ""}
              </Td>
            ))}
          </tr>
        </tfoot>
      )}
    </Tabla>
  );
}
