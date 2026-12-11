import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { formatoARS, formatoCantidad } from "@/lib/dinero";
import { formatoFecha, formatoFechaHora } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";
import { estadoPresupuestoVisible } from "@/lib/ventas";
import { EncabezadoPagina, EnlaceBoton, Insignia, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { AnularPresupuesto } from "./anular";

export const metadata = { title: "Presupuesto" };
const TONO = { VIGENTE: "azul", VENCIDO: "amarillo", CONVERTIDO: "verde", ANULADO: "rojo" } as const;

export default async function PaginaPresupuesto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nuevo?: string }> }) {
  const u = await requerirUsuario();
  const p = await db.presupuesto.findUnique({ where: { id: Number((await params).id) || -1 }, include: { items: { orderBy: { id: "asc" } }, usuario: true, venta: true } });
  if (!p || (u.rol === "VENDEDOR" && p.usuarioId !== u.id)) notFound();
  const nuevo = (await searchParams).nuevo;
  const est = estadoPresupuestoVisible(p);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <EncabezadoPagina
        titulo={`Presupuesto N° ${formatoNumeroInterno(p.numero)}`}
        descripcion={`${formatoFechaHora(p.creadoEn)} · ${p.usuario.nombre}${p.clienteNombre ? ` · ${p.clienteNombre}` : ""}`}
        acciones={
          <div className="flex flex-wrap gap-2">
            <EnlaceBoton href={`/imprimir/presupuesto/${p.id}`} variante="primario">Imprimir</EnlaceBoton>
            {est === "VIGENTE" && <EnlaceBoton href={`/ventas/nueva?presupuesto=${p.id}`}>Convertir en venta</EnlaceBoton>}
          </div>
        }
      />
      {nuevo && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-900">Presupuesto guardado.</p>}
      <div className="flex items-center gap-3 text-sm">
        <Insignia tono={TONO[est]}>{est.charAt(0) + est.slice(1).toLowerCase()}</Insignia>
        <span className="text-slate-600">Válido hasta el {formatoFecha(p.vencimiento)}</span>
        {p.venta && <Link className="text-marca-700 hover:underline" href={`/ventas/${p.venta.id}`}>Ver la venta N° {formatoNumeroInterno(p.venta.numero)}</Link>}
      </div>
      <Tarjeta>
        <Tabla>
          <thead><tr><Th>Producto</Th><Th className="text-right">Cant.</Th><Th className="text-right">Precio</Th><Th className="text-right">Importe</Th></tr></thead>
          <tbody>
            {p.items.map((i) => (
              <tr key={i.id}>
                <Td>{i.descripcion}<span className="block text-xs text-slate-500">{i.codigo}</span></Td>
                <Td className="text-right">{formatoCantidad(i.cantidad)}</Td>
                <Td className="text-right">{formatoARS(i.precioUnitario)}</Td>
                <Td className="text-right">{formatoARS(i.neto)}</Td>
              </tr>
            ))}
          </tbody>
        </Tabla>
        <p className="mt-3 text-right text-lg font-bold">Total {formatoARS(p.total)}</p>
        {p.observaciones && <p className="mt-2 text-sm text-slate-600">{p.observaciones}</p>}
      </Tarjeta>
      {est === "VIGENTE" && <AnularPresupuesto id={p.id} />}
    </div>
  );
}
