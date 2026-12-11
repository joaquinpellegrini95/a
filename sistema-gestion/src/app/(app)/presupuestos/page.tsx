import Link from "next/link";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { formatoARS } from "@/lib/dinero";
import { formatoFecha, formatoFechaHora } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";
import { estadoPresupuestoVisible } from "@/lib/ventas";
import { EncabezadoPagina, EnlaceBoton, Insignia, Paginacion, Tabla, Tarjeta, Td, Th } from "@/components/ui";

export const metadata = { title: "Presupuestos" };
const POR_PAGINA = 25;

const TONO = { VIGENTE: "azul", VENCIDO: "amarillo", CONVERTIDO: "verde", ANULADO: "rojo" } as const;

export default async function PaginaPresupuestos({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const u = await requerirUsuario();
  const pagina = Math.max(1, Number((await searchParams).pagina) || 1);
  const where = u.rol === "VENDEDOR" ? { usuarioId: u.id } : {};
  const [total, lista] = await Promise.all([
    db.presupuesto.count({ where }),
    db.presupuesto.findMany({ where, orderBy: { creadoEn: "desc" }, skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA, include: { usuario: true } }),
  ]);
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <EncabezadoPagina titulo="Presupuestos" descripcion="Cotizaciones que no descuentan stock ni mueven la caja." acciones={<EnlaceBoton href="/presupuestos/nuevo" variante="primario">Nuevo presupuesto</EnlaceBoton>} />
      <Tarjeta>
        {lista.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Todavía no hay presupuestos.</p>
        ) : (
          <Tabla>
            <thead><tr><Th>N°</Th><Th>Fecha</Th><Th>Cliente</Th><Th>Vence</Th><Th className="text-right">Total</Th><Th>Estado</Th></tr></thead>
            <tbody>
              {lista.map((p) => {
                const est = estadoPresupuestoVisible(p);
                return (
                  <tr key={p.id}>
                    <Td><Link className="font-medium text-marca-700 hover:underline" href={`/presupuestos/${p.id}`}>{formatoNumeroInterno(p.numero)}</Link></Td>
                    <Td>{formatoFechaHora(p.creadoEn)}</Td>
                    <Td>{p.clienteNombre ?? "—"}</Td>
                    <Td>{formatoFecha(p.vencimiento)}</Td>
                    <Td className="text-right font-medium">{formatoARS(p.total)}</Td>
                    <Td><Insignia tono={TONO[est]}>{est.charAt(0) + est.slice(1).toLowerCase()}</Insignia></Td>
                  </tr>
                );
              })}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
      <Paginacion pagina={pagina} totalPaginas={Math.max(1, Math.ceil(total / POR_PAGINA))} ruta="/presupuestos" params={{}} />
    </div>
  );
}
