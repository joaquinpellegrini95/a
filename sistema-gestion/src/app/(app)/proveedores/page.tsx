import Link from "next/link";
import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { formatoARS } from "@/lib/dinero";
import { EncabezadoPagina, EnlaceBoton, Insignia, Tabla, Tarjeta, Td, Th } from "@/components/ui";

export const metadata = { title: "Proveedores" };

export default async function PaginaProveedores({ searchParams }: { searchParams: Promise<{ creado?: string; q?: string }> }) {
  await requerirPermisoPagina("editarProductos");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const proveedores = await db.proveedor.findMany({
    where: q ? { razonSocial: { contains: q, mode: "insensitive" } } : {},
    orderBy: [{ activo: "desc" }, { razonSocial: "asc" }],
    include: { _count: { select: { productos: true } } },
  });
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <EncabezadoPagina titulo="Proveedores" descripcion="A quién le comprás la mercadería. Con la cuenta corriente de cada uno." acciones={<EnlaceBoton href="/proveedores/nuevo" variante="primario">Nuevo proveedor</EnlaceBoton>} />
      {sp.creado && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Proveedor creado.</p>}
      <form method="get"><input name="q" defaultValue={q} placeholder="Buscar proveedor…" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-sm" /></form>
      <Tarjeta>
        {proveedores.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">{q ? "No hay proveedores con ese nombre." : "Todavía no cargaste proveedores."}</p>
        ) : (
          <Tabla>
            <thead><tr><Th>Proveedor</Th><Th>Teléfono</Th><Th className="text-right">Productos</Th><Th className="text-right">Le debemos</Th><Th>Estado</Th></tr></thead>
            <tbody>
              {proveedores.map((p) => (
                <tr key={p.id}>
                  <Td><Link href={`/proveedores/${p.id}`} className="font-medium text-marca-700 hover:underline">{p.razonSocial}</Link></Td>
                  <Td>{p.telefono ?? "—"}</Td>
                  <Td className="text-right">{p._count.productos}</Td>
                  <Td className="text-right">{p.saldo.gt(0) ? <b className="text-red-700">{formatoARS(p.saldo)}</b> : "—"}</Td>
                  <Td>{p.activo ? <Insignia tono="verde">Activo</Insignia> : <Insignia>Inactivo</Insignia>}</Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </div>
  );
}
