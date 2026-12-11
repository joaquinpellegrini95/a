import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { formatoARS } from "@/lib/dinero";
import { formatoFechaHora, hoyAR, rangoDiaAR } from "@/lib/fecha";
import { formatoNumeroInterno } from "@/lib/numeracion";
import { EncabezadoPagina, EnlaceBoton, Input, Insignia, Paginacion, Select, Tabla, Tarjeta, Td, Th } from "@/components/ui";

export const metadata = { title: "Ventas" };
const POR_PAGINA = 25;
type Params = { cliente?: string; desde?: string; hasta?: string; vendedor?: string; medio?: string; producto?: string; estado?: string; pagina?: string };

export default async function PaginaVentas({ searchParams }: { searchParams: Promise<Params> }) {
  const u = await requerirUsuario();
  const sp = await searchParams;
  const esVendedor = u.rol === "VENDEDOR";
  const hoy = hoyAR();
  const desde = sp.desde || hoy;
  const hasta = sp.hasta || desde;
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const rango = /^\d{4}-\d{2}-\d{2}$/.test(desde) && /^\d{4}-\d{2}-\d{2}$/.test(hasta) ? rangoDiaAR(desde, hasta) : rangoDiaAR(hoy);

  const where: Prisma.VentaWhereInput = { creadoEn: { gte: rango.desde, lt: rango.hasta } };
  if (esVendedor) where.usuarioId = u.id;
  else if (sp.vendedor) where.usuarioId = Number(sp.vendedor) || -1;
  if (sp.cliente?.trim()) where.cliente = { nombre: { contains: sp.cliente.trim(), mode: "insensitive" } };
  if (sp.medio) where.pagos = { some: { medioPagoId: Number(sp.medio) || -1 } };
  if (sp.producto?.trim()) where.items = { some: { OR: [{ descripcion: { contains: sp.producto.trim(), mode: "insensitive" } }, { codigo: { contains: sp.producto.trim(), mode: "insensitive" } }] } };
  if (sp.estado === "CONFIRMADA" || sp.estado === "ANULADA") where.estado = sp.estado;

  const [total, ventas, vendedores, medios, suma] = await Promise.all([
    db.venta.count({ where }),
    db.venta.findMany({ where, orderBy: { creadoEn: "desc" }, skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA, include: { usuario: true, cliente: true, pagos: { include: { medioPago: true } } } }),
    esVendedor ? Promise.resolve([]) : db.usuario.findMany({ orderBy: { nombre: "asc" } }),
    db.medioPago.findMany({ orderBy: [{ orden: "asc" }, { nombre: "asc" }] }),
    db.venta.aggregate({ where: { ...where, estado: "CONFIRMADA" }, _sum: { total: true }, _count: true }),
  ]);
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const params = { cliente: sp.cliente, desde: sp.desde, hasta: sp.hasta, vendedor: sp.vendedor, medio: sp.medio, producto: sp.producto, estado: sp.estado };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <EncabezadoPagina titulo="Ventas" descripcion={esVendedor ? "Tus ventas." : undefined} acciones={<EnlaceBoton href="/ventas/nueva" variante="primario">Nueva venta</EnlaceBoton>} />
      <Tarjeta>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" method="get">
          <label className="text-xs text-slate-600">Desde<Input type="date" name="desde" defaultValue={desde} /></label>
          <label className="text-xs text-slate-600">Hasta<Input type="date" name="hasta" defaultValue={hasta} /></label>
          {!esVendedor && (
            <label className="text-xs text-slate-600">Vendedor
              <Select name="vendedor" defaultValue={sp.vendedor ?? ""}><option value="">Todos</option>{vendedores.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}</Select>
            </label>
          )}
          <label className="text-xs text-slate-600">Medio de pago
            <Select name="medio" defaultValue={sp.medio ?? ""}><option value="">Todos</option>{medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</Select>
          </label>
          <label className="text-xs text-slate-600">Cliente<Input name="cliente" defaultValue={sp.cliente ?? ""} placeholder="Nombre" /></label>
          <label className="text-xs text-slate-600">Producto<Input name="producto" defaultValue={sp.producto ?? ""} placeholder="Nombre o código" /></label>
          <label className="text-xs text-slate-600">Estado
            <Select name="estado" defaultValue={sp.estado ?? ""}><option value="">Todas</option><option value="CONFIRMADA">Confirmadas</option><option value="ANULADA">Anuladas</option></Select>
          </label>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6">
            <button className="rounded-lg bg-marca-600 px-4 py-2 text-sm font-medium text-white hover:bg-marca-700" type="submit">Filtrar</button>
            <Link href="/ventas" className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Hoy</Link>
          </div>
        </form>
      </Tarjeta>

      <p className="text-sm text-slate-600">{suma._count} ventas confirmadas · total <b className="text-slate-900">{formatoARS(suma._sum.total ?? 0)}</b></p>

      <Tarjeta>
        {ventas.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No hay ventas en este período.</p>
        ) : (
          <Tabla>
            <thead><tr><Th>N°</Th><Th>Fecha</Th>{!esVendedor && <Th>Vendedor</Th>}<Th>Cliente</Th><Th>Pago</Th><Th className="text-right">Total</Th><Th>Estado</Th></tr></thead>
            <tbody>
              {ventas.map((v) => (
                <tr key={v.id}>
                  <Td><Link className="font-medium text-marca-700 hover:underline" href={`/ventas/${v.id}`}>{formatoNumeroInterno(v.numero)}</Link></Td>
                  <Td>{formatoFechaHora(v.creadoEn)}</Td>
                  {!esVendedor && <Td>{v.usuario.nombre}</Td>}
                  <Td>{v.cliente?.nombre ?? "—"}</Td>
                  <Td>{v.pagos.map((p) => p.medioPago.nombre).join(" + ")}</Td>
                  <Td className="text-right font-medium">{formatoARS(v.total)}</Td>
                  <Td>{v.estado === "ANULADA" ? <Insignia tono="rojo">Anulada</Insignia> : <Insignia tono="verde">Confirmada</Insignia>}</Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
      <Paginacion pagina={pagina} totalPaginas={totalPaginas} ruta="/ventas" params={params} />
    </div>
  );
}
