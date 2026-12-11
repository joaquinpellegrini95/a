import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { ReporteCaja } from "@/components/reporte-caja";

export const metadata = { title: "Reporte de caja" };

export default async function ImprimirCaja({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirUsuario();
  const id = Number((await params).id) || -1;
  const caja = await db.caja.findUnique({ where: { id } });
  if (!caja || (u.rol === "VENDEDOR" && caja.usuarioId !== u.id)) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <style>{"@page { size: A4; margin: 15mm; }"}</style>
      <ReporteCaja cajaId={id} />
    </div>
  );
}
