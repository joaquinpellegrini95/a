import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { EnlaceBoton } from "@/components/ui";
import { ReporteCaja } from "@/components/reporte-caja";

export const metadata = { title: "Reporte de caja" };

export default async function PaginaReporteCaja({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  const id = Number((await params).id) || -1;
  const caja = await db.caja.findUnique({ where: { id } });
  if (!caja || (u.rol === "VENDEDOR" && caja.usuarioId !== u.id)) notFound();
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex justify-end gap-2">
        <EnlaceBoton href="/caja">Volver a Caja</EnlaceBoton>
        <EnlaceBoton href={`/imprimir/caja/${id}`} variante="primario">Imprimir</EnlaceBoton>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><ReporteCaja cajaId={id} /></div>
    </div>
  );
}
