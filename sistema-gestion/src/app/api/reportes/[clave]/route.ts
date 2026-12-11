import { NextResponse, type NextRequest } from "next/server";
import { usuarioActual } from "@/lib/sesion";
import { buscarReporte, normalizarPeriodo, reportePermitido } from "@/lib/reportes";
import { reporteACsv, reporteAXlsx } from "@/lib/reportes-exportar";
import { formatoFecha } from "@/lib/fecha";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ clave: string }> }) {
  const u = await usuarioActual();
  if (!u) return new NextResponse("No autorizado", { status: 401 });
  const { clave } = await params;
  const rep = buscarReporte(clave);
  if (!rep) return new NextResponse("No existe ese reporte", { status: 404 });
  if (!reportePermitido(rep, u.rol)) return new NextResponse("Sin permiso", { status: 403 });

  const sp = req.nextUrl.searchParams;
  const { desde, hasta } = normalizarPeriodo(sp.get("desde"), sp.get("hasta"));
  const r = await rep.ejecutar({ desde, hasta, usuario: { id: u.id, rol: u.rol } });
  const periodo = rep.conFechas ? `Del ${formatoFecha(`${desde}T12:00:00Z`)} al ${formatoFecha(`${hasta}T12:00:00Z`)}` : null;
  const nombre = `${rep.clave}${rep.conFechas ? `_${desde}_a_${hasta}` : ""}`;

  if (sp.get("formato") === "csv") {
    return new NextResponse(reporteACsv(rep.titulo, periodo, r), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nombre}.csv"`, "Cache-Control": "no-store" },
    });
  }
  const buf = await reporteAXlsx(rep.titulo, periodo, r);
  return new NextResponse(new Uint8Array(buf), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${nombre}.xlsx"`, "Cache-Control": "no-store" },
  });
}
