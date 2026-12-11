import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { formatoARS } from "@/lib/dinero";
import { formatoFecha } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";
import { EncabezadoPagina, EnlaceBoton, Insignia, Paginacion, Select, Tabla, Tarjeta, Td, Th } from "@/components/ui";

export const metadata = { title: "Compras" };
const POR_PAGINA = 25;

export default async function PaginaCompras({ searchParams }: { searchParams: Promise<{ proveedor?: string; pagina?: string }> }) {
  await requerirPermisoPagina("cargarComprasAjustarStock");
  const sp = await searchParams;
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const where: Prisma.CompraWhereInput = sp.proveedor ? { proveedorId: Number(sp.proveedor) || -1 } : {};
  const [total, compras, proveedores] = await Promise.all([
    db.compra.count({ where }),
    db.compra.findMany({ where, orderBy: [{ fecha: "desc" }, { id: "desc" }], skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA, include: { proveedor: true } }),
    db.proveedor.findMany({ orderBy: { razonSocial: "asc" } }),
  ]);
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <EncabezadoPagina titulo="Compras" descripcion="Mercadería que le comprás a tus proveedores." acciones={<EnlaceBoton href="/compras/nueva" variante="primario">Nueva compra</EnlaceBoton>} />
      <form method="get" className="flex items-end gap-3">
        <label className="text-xs text-slate-600">Proveedor
          <Select name="proveedor" defaultValue={sp.proveedor ?? ""}><option value="">Todos</option>{proveedores.map((p) => <option key={p.id} value={p.id}>{p.razonSocial}</option>)}</Select>
        </label>
        <button className="rounded-lg bg-marca-600 px-4 py-2 text-sm font-medium text-white hover:bg-marca-700" type="submit">Filtrar</button>
      </form>
      <Tarjeta>
        {compras.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Todavía no hay compras.</p>
        ) : (
          <Tabla>
            <thead><tr><Th>N°</Th><Th>Fecha</Th><Th>Proveedor</Th><Th>Comprobante</Th><Th className="text-right">Total</Th><Th>Estado</Th></tr></thead>
            <tbody>
              {compras.map((c) => (
                <tr key={c.id}>
                  <Td><Link className="font-medium text-marca-700 hover:underline" href={`/compras/${c.id}`}>{formatoNumeroInterno(c.numero)}</Link></Td>
                  <Td>{formatoFecha(c.fecha)}</Td>
                  <Td>{c.proveedor.razonSocial}</Td>
                  <Td>{[c.tipoComprobante, c.numeroComprobante].filter(Boolean).join(" ") || "—"}</Td>
                  <Td className="text-right font-medium">{formatoARS(c.total)}</Td>
                  <Td>{c.estado === "ANULADA" ? <Insignia tono="rojo">Anulada</Insignia> : <Insignia tono="verde">Confirmada</Insignia>}</Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
      <Paginacion pagina={pagina} totalPaginas={Math.max(1, Math.ceil(total / POR_PAGINA))} ruta="/compras" params={{ proveedor: sp.proveedor }} />
    </div>
  );
}
