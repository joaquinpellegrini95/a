import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { ResumenReporte, TablaReporte } from "@/components/tabla-reporte";
import { buscarReporte, normalizarPeriodo, reportePermitido } from "@/lib/reportes";
import { formatoFecha, formatoFechaHora } from "@/lib/fecha";

export const metadata = { title: "Reporte" };

export default async function ImprimirReporte({ params, searchParams }: { params: Promise<{ clave: string }>; searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  const u = await requerirUsuario();
  const rep = buscarReporte((await params).clave);
  if (!rep) notFound();
  if (!reportePermitido(rep, u.rol)) redirect("/?sin_permiso=1");
  const sp = await searchParams;
  const { desde, hasta } = normalizarPeriodo(sp.desde, sp.hasta);
  const [r, config] = await Promise.all([rep.ejecutar({ desde, hasta, usuario: { id: u.id, rol: u.rol } }), db.configuracion.findUnique({ where: { id: 1 } })]);
  return (
    <div className="mx-auto max-w-4xl text-sm">
      <style>{"@page { size: A4; margin: 15mm; }"}</style>
      <p className="text-lg font-bold">{config?.nombreNegocio ?? "Mi comercio"}</p>
      <p className="text-xl font-bold">{rep.titulo}</p>
      <p className="mb-3 text-slate-600">
        {rep.conFechas ? `Del ${formatoFecha(`${desde}T12:00:00Z`)} al ${formatoFecha(`${hasta}T12:00:00Z`)} · ` : ""}Emitido el {formatoFechaHora(new Date())}
      </p>
      <ResumenReporte r={r} claro />
      <TablaReporte r={r} />
      {r.nota && <p className="mt-3 text-xs text-slate-600">{r.nota}</p>}
    </div>
  );
}
