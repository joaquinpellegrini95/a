import { db } from "@/lib/db";
import { requerirPermisoPagina } from "@/lib/sesion";
import { formatoCantidad } from "@/lib/dinero";
import { formatoFechaHora } from "@/lib/fecha";
import { EncabezadoPagina, EnlaceBoton, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { AjusteStock } from "./ajuste-stock";

export const metadata = { title: "Ajuste de stock" };

export default async function PaginaAjuste({ searchParams }: { searchParams: Promise<{ producto?: string }> }) {
  await requerirPermisoPagina("cargarComprasAjustarStock");
  const id = Number((await searchParams).producto) || 0;
  const [p, recientes] = await Promise.all([
    id ? db.producto.findUnique({ where: { id } }) : null,
    db.movimientoStock.findMany({ where: { tipo: "AJUSTE" }, orderBy: { id: "desc" }, take: 15, include: { producto: true, usuario: true } }),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <EncabezadoPagina titulo="Ajuste de stock" descripcion="Para rotura, vencimiento, pérdidas o un conteo de inventario. Siempre con motivo." acciones={<EnlaceBoton href="/productos">← Productos</EnlaceBoton>} />
      <AjusteStock inicial={p ? { id: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, costo: p.costo.toFixed(2), stock: p.stockActual.toString() } : undefined} />
      <Tarjeta titulo="Últimos ajustes">
        {recientes.length === 0 ? <p className="text-sm text-slate-500">Todavía no hay ajustes.</p> : (
          <Tabla>
            <thead><tr><Th>Fecha</Th><Th>Producto</Th><Th>Motivo</Th><Th>Usuario</Th><Th className="text-right">Cantidad</Th><Th className="text-right">Saldo</Th></tr></thead>
            <tbody>
              {recientes.map((m) => (
                <tr key={m.id}><Td>{formatoFechaHora(m.creadoEn)}</Td><Td>{m.producto.nombre}</Td><Td>{m.motivo}</Td><Td>{m.usuario.nombre}</Td><Td className="text-right">{m.cantidad.gt(0) ? "+" : ""}{formatoCantidad(m.cantidad)}</Td><Td className="text-right">{formatoCantidad(m.saldo)}</Td></tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </div>
  );
}
