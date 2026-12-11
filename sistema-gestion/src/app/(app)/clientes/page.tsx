import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { formatoARS } from "@/lib/dinero";
import { EncabezadoPagina, EnlaceBoton, Insignia, Paginacion, Tabla, Tarjeta, Td, Th } from "@/components/ui";

export const metadata = { title: "Clientes" };
const POR_PAGINA = 25;

export default async function PaginaClientes({ searchParams }: { searchParams: Promise<{ q?: string; deuda?: string; pagina?: string }> }) {
  await requerirPermisoPagina("vender");
  const sp = await searchParams;
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const where: Prisma.ClienteWhereInput = {};
  const palabras = (sp.q ?? "").trim().split(/\s+/).filter(Boolean);
  if (palabras.length) where.AND = palabras.map((w) => ({ OR: [{ nombre: { contains: w, mode: "insensitive" } }, { documento: { contains: w } }] }));
  if (sp.deuda === "1") where.saldo = { gt: 0 };
  const [total, clientes] = await Promise.all([
    db.cliente.count({ where }),
    db.cliente.findMany({ where, orderBy: { nombre: "asc" }, skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA }),
  ]);
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <EncabezadoPagina
        titulo="Clientes"
        descripcion="Clientes registrados y su cuenta corriente."
        acciones={<><EnlaceBoton href="/clientes/deudores">Deudores</EnlaceBoton><EnlaceBoton href="/clientes/nuevo" variante="primario">Nuevo cliente</EnlaceBoton></>}
      />
      <form method="get" className="flex flex-wrap items-center gap-3">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Buscar por nombre o documento…" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-sm" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="deuda" value="1" defaultChecked={sp.deuda === "1"} /> Solo con deuda</label>
        <button className="rounded-lg bg-marca-600 px-4 py-2 text-sm font-medium text-white hover:bg-marca-700" type="submit">Buscar</button>
      </form>
      <Tarjeta>
        {clientes.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No hay clientes para mostrar.</p>
        ) : (
          <Tabla>
            <thead><tr><Th>Cliente</Th><Th>Documento</Th><Th>Teléfono</Th><Th className="text-right">Saldo</Th></tr></thead>
            <tbody>
              {clientes.map((c) => (
                <tr key={c.id}>
                  <Td><Link className="font-medium text-marca-700 hover:underline" href={`/clientes/${c.id}`}>{c.nombre}</Link>{!c.activo && <span className="ml-2"><Insignia>Inactivo</Insignia></span>}</Td>
                  <Td>{c.documento ? `${c.tipoDocumento ?? ""} ${c.documento}` : "—"}</Td>
                  <Td>{c.telefono ?? "—"}</Td>
                  <Td className="text-right">{c.saldo.gt(0) ? <span className="font-semibold text-red-700">{formatoARS(c.saldo)}</span> : c.saldo.isNegative() ? <span className="text-emerald-700">{formatoARS(c.saldo.neg())} a favor</span> : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
      <Paginacion pagina={pagina} totalPaginas={Math.max(1, Math.ceil(total / POR_PAGINA))} ruta="/clientes" params={{ q: sp.q, deuda: sp.deuda }} />
    </div>
  );
}
