import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { registrarAuditoria } from "@/lib/auditoria";
import { generarExcelDeDatos } from "@/lib/exportar-datos";
import { hoyAR } from "@/lib/fecha";

export const dynamic = "force-dynamic";

/** Descarga de todos los datos del negocio en un Excel. Solo el administrador. */
export async function GET() {
  const u = await usuarioActual();
  if (!u) return new NextResponse("No autorizado", { status: 401 });
  if (!puede(u.rol, "gestionarUsuariosYConfiguracion")) return new NextResponse("Sin permiso", { status: 403 });
  const buf = await generarExcelDeDatos();
  await registrarAuditoria({ usuarioId: u.id, accion: "descarga_de_datos", entidad: "sistema" });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="mis-datos-${hoyAR()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
