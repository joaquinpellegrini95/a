import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { usuarioActual } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { ETIQUETA_UNIDAD, generarCsv, generarXlsx, type FilaExportable } from "@/lib/importacion";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const u = await usuarioActual();
  if (!u) return new NextResponse("No autorizado", { status: 401 });
  if (!puede(u.rol, "verCostos")) return new NextResponse("Sin permiso", { status: 403 });

  const formato = req.nextUrl.searchParams.get("formato") === "csv" ? "csv" : "xlsx";
  const listas = await db.listaPrecio.findMany({ where: { activo: true }, orderBy: [{ esGeneral: "desc" }, { nombre: "asc" }] });
  const productos = await db.producto.findMany({
    where: { activo: true },
    orderBy: { codigo: "asc" },
    include: { categoria: true, marca: true, proveedor: true, codigosBarra: true, precios: true },
  });
  const filas: FilaExportable[] = productos.map((p) => ({
    codigo: p.codigo,
    nombre: p.nombre,
    barras: p.codigosBarra.map((b) => b.codigo).join(";"),
    categoria: p.categoria?.nombre ?? "",
    marca: p.marca?.nombre ?? "",
    proveedor: p.proveedor?.razonSocial ?? "",
    unidad: ETIQUETA_UNIDAD[p.unidad],
    iva: p.alicuotaIva.toString(),
    costo: p.costo.toFixed(2),
    precios: Object.fromEntries(
      listas.map((l) => [l.nombre, p.precios.find((x) => x.listaId === l.id)?.precio.toFixed(2) ?? ""]),
    ),
    stock: p.stockActual.toString(),
    stockMinimo: p.stockMinimo.toString(),
  }));

  const fecha = new Date().toISOString().slice(0, 10);
  if (formato === "csv") {
    return new NextResponse(generarCsv(filas, listas, true), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="productos-${fecha}.csv"`,
      },
    });
  }
  const buf = await generarXlsx(filas, listas, true);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="productos-${fecha}.xlsx"`,
    },
  });
}
