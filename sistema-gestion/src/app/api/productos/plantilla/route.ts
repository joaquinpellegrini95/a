import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { usuarioActual } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { generarXlsx, type FilaExportable } from "@/lib/importacion";

export const dynamic = "force-dynamic";

/** Planilla de ejemplo con los encabezados que entiende la importación. */
export async function GET() {
  const u = await usuarioActual();
  if (!u) return new NextResponse("No autorizado", { status: 401 });
  if (!puede(u.rol, "editarProductos")) return new NextResponse("Sin permiso", { status: 403 });

  const listas = await db.listaPrecio.findMany({ where: { activo: true }, orderBy: [{ esGeneral: "desc" }, { nombre: "asc" }] });
  const ejemplo: FilaExportable = {
    codigo: "00001",
    nombre: "Yerba mate 1 kg",
    barras: "7790000000011",
    categoria: "Almacén",
    marca: "Marca Ejemplo",
    proveedor: "Distribuidora Ejemplo",
    unidad: "unidad",
    iva: "21",
    costo: "1500.00",
    precios: Object.fromEntries(listas.map((l, i) => [l.nombre, i === 0 ? "2100.00" : ""])),
    stock: "24",
    stockMinimo: "6",
  };
  const buf = await generarXlsx([ejemplo], listas, true, "Productos");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="plantilla-productos.xlsx"',
    },
  });
}
