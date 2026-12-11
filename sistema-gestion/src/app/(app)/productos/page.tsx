import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { formatoARS, formatoCantidad } from "@/lib/dinero";
import { BotonEnviarBusqueda, FiltrosPlegables } from "./filtros";
import { EncabezadoPagina, EnlaceBoton, Insignia, Paginacion, Tabla, Tarjeta, Td, Th } from "@/components/ui";

export const metadata = { title: "Productos" };

const POR_PAGINA = 25;

type Params = { q?: string; categoria?: string; marca?: string; proveedor?: string; estado?: string; bajo?: string; pagina?: string };

export default async function PaginaProductos({ searchParams }: { searchParams: Promise<Params> }) {
  const u = await requerirUsuario();
  const sp = await searchParams;
  const verCostos = puede(u.rol, "verCostos");
  const editar = puede(u.rol, "editarProductos");
  const pagina = Math.max(1, Number(sp.pagina) || 1);

  const where: Prisma.ProductoWhereInput = {};
  const palabras = (sp.q ?? "").trim().split(/\s+/).filter(Boolean);
  if (palabras.length > 0) {
    where.AND = palabras.map((w) => ({
      OR: [
        { nombre: { contains: w, mode: "insensitive" } },
        { codigo: { contains: w, mode: "insensitive" } },
        { codigosBarra: { some: { codigo: { contains: w } } } },
      ],
    }));
  }
  if (sp.categoria) where.categoriaId = Number(sp.categoria);
  if (sp.marca) where.marcaId = Number(sp.marca);
  if (sp.proveedor) where.proveedorId = Number(sp.proveedor);
  const estado = sp.estado ?? "activos";
  if (estado === "activos") where.activo = true;
  if (estado === "inactivos") where.activo = false;
  if (sp.bajo === "1") {
    const ids = await db.$queryRaw<{ id: number }[]>`SELECT id FROM productos WHERE "stockActual" < "stockMinimo"`;
    where.id = { in: ids.map((i) => i.id) };
  }

  const [total, productos, categorias, marcas, proveedores, general] = await Promise.all([
    db.producto.count({ where }),
    db.producto.findMany({
      where,
      orderBy: { nombre: "asc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: { categoria: true, marca: true, precios: { where: { lista: { esGeneral: true } } } },
    }),
    db.categoria.findMany({ where: { activo: true }, orderBy: { nombre: "asc" } }),
    db.marca.findMany({ where: { activo: true }, orderBy: { nombre: "asc" } }),
    db.proveedor.findMany({ where: { activo: true }, orderBy: { razonSocial: "asc" } }),
    db.listaPrecio.findFirst({ where: { esGeneral: true } }),
  ]);
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));

  return (
    <>
      <EncabezadoPagina
        titulo="Productos"
        descripcion={`${total} ${total === 1 ? "producto" : "productos"}`}
        acciones={
          editar && (
            <>
              <EnlaceBoton href="/productos/ajuste">Ajustar stock</EnlaceBoton>
              <EnlaceBoton href="/productos/precios">Actualizar precios</EnlaceBoton>
              <EnlaceBoton href="/productos/categorias">Categorías y marcas</EnlaceBoton>
              <EnlaceBoton href="/productos/importar">Importar</EnlaceBoton>
              {verCostos && <a href="/api/productos/exportar?formato=xlsx" className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">Exportar Excel</a>}
              <EnlaceBoton href="/productos/nuevo" variante="primario">+ Nuevo producto</EnlaceBoton>
            </>
          )
        }
      />
      <Tarjeta className="mb-4">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6" role="search">
          <input name="q" defaultValue={sp.q} placeholder="Buscar por nombre, código o código de barras" className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2" autoFocus />
          <FiltrosPlegables hayFiltros={!!(sp.categoria || sp.marca || sp.proveedor || sp.bajo || (sp.estado && sp.estado !== "activos"))}>
          <select name="categoria" defaultValue={sp.categoria ?? ""} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Todas las categorías</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <select name="marca" defaultValue={sp.marca ?? ""} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Todas las marcas</option>
            {marcas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
          <select name="proveedor" defaultValue={sp.proveedor ?? ""} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Todos los proveedores</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.razonSocial}</option>)}
          </select>
          <select name="estado" defaultValue={estado} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="activos">Activos</option>
            <option value="inactivos">Dados de baja</option>
            <option value="todos">Todos</option>
          </select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="bajo" value="1" defaultChecked={sp.bajo === "1"} /> Solo bajo stock mínimo</label>
          </FiltrosPlegables>
          <BotonEnviarBusqueda />
        </form>
      </Tarjeta>

      <Tarjeta className="!p-0">
        <Tabla>
          <thead>
            <tr>
              <Th className="hidden md:table-cell">Código</Th>
              <Th>Producto</Th>
              <Th className="hidden md:table-cell">Categoría</Th>
              <Th className="text-right">Stock</Th>
              {verCostos && <Th className="hidden text-right lg:table-cell">Costo</Th>}
              <Th className="text-right">{general?.nombre ?? "Precio"}</Th>
            </tr>
          </thead>
          <tbody>
            {productos.length === 0 && (
              <tr><Td colSpan={6} className="py-8 text-center text-slate-500">No hay productos que coincidan con la búsqueda.</Td></tr>
            )}
            {productos.map((p) => {
              const bajo = p.stockActual.lt(p.stockMinimo);
              return (
                <tr key={p.id} className="hover:bg-slate-50">
                  <Td className="hidden whitespace-nowrap font-mono text-xs md:table-cell">{p.codigo}</Td>
                  <Td>
                    <Link href={`/productos/${p.id}`} className="font-medium text-slate-900 hover:underline">{p.nombre}</Link>
                    {!p.activo && <span className="ml-2"><Insignia tono="rojo">Baja</Insignia></span>}
                    <span className="block text-xs text-slate-500"><span className="font-mono md:hidden">{p.codigo}</span>{p.marca && <span className="md:before:content-none before:mx-1 before:content-['·'] md:before:mx-0">{p.marca.nombre}</span>}</span>
                  </Td>
                  <Td className="hidden text-slate-600 md:table-cell">{p.categoria?.nombre ?? "—"}</Td>
                  <Td className="whitespace-nowrap text-right">
                    <span className={bajo ? "font-semibold text-red-600" : ""}>{formatoCantidad(p.stockActual)}</span>
                    {bajo && <span className="ml-1 text-xs text-red-600" title="Por debajo del stock mínimo">▼</span>}
                  </Td>
                  {verCostos && <Td className="hidden whitespace-nowrap text-right lg:table-cell">{formatoARS(p.costo)}</Td>}
                  <Td className="whitespace-nowrap text-right font-medium">{p.precios[0] ? formatoARS(p.precios[0].precio) : "—"}</Td>
                </tr>
              );
            })}
          </tbody>
        </Tabla>
      </Tarjeta>
      <Paginacion pagina={pagina} totalPaginas={totalPaginas} ruta="/productos" params={{ q: sp.q, categoria: sp.categoria, marca: sp.marca, proveedor: sp.proveedor, estado: sp.estado, bajo: sp.bajo }} />
    </>
  );
}
