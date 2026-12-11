import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requerirUsuario } from "@/lib/sesion";
import { Boton, EncabezadoPagina, EnlaceBoton, Input } from "@/components/ui";
import { ResumenReporte, TablaReporte } from "@/components/tabla-reporte";
import { atajosDePeriodo, buscarReporte, normalizarPeriodo, reportePermitido } from "@/lib/reportes";
import { formatoFecha } from "@/lib/fecha";

export const dynamic = "force-dynamic";

export default async function PaginaReporte({ params, searchParams }: { params: Promise<{ clave: string }>; searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  const u = await requerirUsuario();
  const { clave } = await params;
  const rep = buscarReporte(clave);
  if (!rep) notFound();
  if (!reportePermitido(rep, u.rol)) redirect(u.rol === "VENDEDOR" ? "/reportes/mis-ventas" : "/?sin_permiso=1");
  const sp = await searchParams;
  const { desde, hasta } = normalizarPeriodo(sp.desde, sp.hasta);
  const r = await rep.ejecutar({ desde, hasta, usuario: { id: u.id, rol: u.rol } });
  const q = rep.conFechas ? `?desde=${desde}&hasta=${hasta}` : "";
  const puedeExportar = u.rol !== "VENDEDOR";

  return (
    <>
      <EncabezadoPagina
        titulo={rep.titulo}
        descripcion={rep.conFechas ? `Del ${formatoFecha(`${desde}T12:00:00Z`)} al ${formatoFecha(`${hasta}T12:00:00Z`)}.` : rep.descripcion}
        acciones={
          puedeExportar ? (
            <>
              <EnlaceBoton href={`/imprimir/reporte/${rep.clave}${q}`}>Imprimir</EnlaceBoton>
              <a href={`/api/reportes/${rep.clave}${q}${q ? "&" : "?"}formato=xlsx`} className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">Excel</a>
              <a href={`/api/reportes/${rep.clave}${q}${q ? "&" : "?"}formato=csv`} className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">CSV</a>
            </>
          ) : undefined
        }
      />
      {rep.conFechas && (
        <form method="get" className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
          <label className="text-sm">
            <span className="mb-1 block text-slate-600">Desde</span>
            <Input type="date" name="desde" defaultValue={desde} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-slate-600">Hasta</span>
            <Input type="date" name="hasta" defaultValue={hasta} />
          </label>
          <Boton type="submit">Ver</Boton>
          <div className="flex flex-wrap gap-1.5 text-sm">
            {atajosDePeriodo().map((a) => (
              <Link key={a.etiqueta} href={`/reportes/${rep.clave}?desde=${a.desde}&hasta=${a.hasta}`} className="rounded-full border border-slate-300 bg-white px-3 py-1 text-slate-700 hover:bg-slate-50">
                {a.etiqueta}
              </Link>
            ))}
          </div>
        </form>
      )}
      <ResumenReporte r={r} />
      <TablaReporte r={r} />
      {r.nota && <p className="mt-3 text-xs text-slate-500">{r.nota}</p>}
      {u.rol !== "VENDEDOR" && (
        <p className="mt-4 text-sm">
          <Link href="/reportes" className="text-marca-700 hover:underline">← Todos los reportes</Link>
        </p>
      )}
    </>
  );
}
