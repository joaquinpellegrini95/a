import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { formatoARS, formatoCantidad, margenDePrecio } from "@/lib/dinero";
import { formatoFechaHora } from "@/lib/fecha";
import { EncabezadoPagina, Insignia, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { FormularioProducto } from "../formulario-producto";
import { BotonBaja } from "./boton-baja";
import { opcionesFormulario } from "../datos";

const TIPO_MOV: Record<string, string> = {
  INICIAL: "Stock inicial",
  VENTA: "Venta",
  COMPRA: "Compra",
  AJUSTE: "Ajuste",
  DEVOLUCION: "Devolución",
  ANULACION: "Anulación",
};

export default async function FichaProducto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ creado?: string }> }) {
  const u = await requerirUsuario();
  const { id: idTexto } = await params;
  const { creado } = await searchParams;
  const id = Number(idTexto);
  if (!Number.isInteger(id)) notFound();

  const p = await db.producto.findUnique({
    where: { id },
    include: { categoria: true, marca: true, proveedor: true, codigosBarra: true, precios: { include: { lista: true } } },
  });
  if (!p) notFound();

  const verCostos = puede(u.rol, "verCostos");
  const editar = puede(u.rol, "editarProductos");
  const movimientos = await db.movimientoStock.findMany({
    where: { productoId: id },
    orderBy: { id: "desc" },
    take: 50,
    include: { usuario: { select: { nombre: true } } },
  });
  const bajo = p.stockActual.lt(p.stockMinimo);

  return (
    <>
      <EncabezadoPagina
        titulo={p.nombre}
        descripcion={`Código ${p.codigo}${p.categoria ? ` · ${p.categoria.nombre}` : ""}${p.marca ? ` · ${p.marca.nombre}` : ""}`}
        acciones={
          <>
            <Link href="/productos" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">← Volver</Link>
            {puede(u.rol, "cargarComprasAjustarStock") && <Link href={`/productos/ajuste?producto=${p.id}`} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">Ajustar stock</Link>}
            {editar && <BotonBaja id={p.id} activo={p.activo} />}
          </>
        }
      />
      {creado && <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Producto creado.</p>}
      {!p.activo && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Este producto está dado de baja: no aparece en ventas, pero conserva su historial.</p>}

      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div>
          {editar ? (
            <Tarjeta titulo="Datos del producto">
              <FormularioProducto
                {...(await opcionesFormulario())}
                producto={{
                  id: p.id,
                  codigo: p.codigo,
                  nombre: p.nombre,
                  categoriaId: p.categoriaId,
                  marcaId: p.marcaId,
                  proveedorId: p.proveedorId,
                  unidad: p.unidad,
                  alicuotaIva: p.alicuotaIva.toString(),
                  costo: p.costo.toString(),
                  stockMinimo: p.stockMinimo.toString(),
                  stockActual: formatoCantidad(p.stockActual),
                  fotoUrl: p.fotoUrl ?? "",
                  codigosBarra: p.codigosBarra.map((b) => b.codigo),
                  precios: Object.fromEntries(p.precios.map((x) => [x.listaId, { precio: x.precio.toString(), fijo: x.fijo }])),
                }}
              />
            </Tarjeta>
          ) : (
            <Tarjeta titulo="Datos del producto">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-slate-500">Proveedor</dt><dd>{p.proveedor?.razonSocial ?? "—"}</dd></div>
                <div><dt className="text-slate-500">Unidad</dt><dd>{p.unidad.toLowerCase()}</dd></div>
                <div><dt className="text-slate-500">IVA</dt><dd>{p.alicuotaIva.toString()}%</dd></div>
                <div><dt className="text-slate-500">Códigos de barras</dt><dd className="font-mono">{p.codigosBarra.map((b) => b.codigo).join(", ") || "—"}</dd></div>
              </dl>
              <h3 className="mb-2 mt-5 font-semibold">Precios (IVA incluido)</h3>
              <ul className="space-y-1 text-sm">
                {p.precios.map((x) => <li key={x.id} className="flex justify-between"><span>{x.lista.nombre}</span><span className="font-medium">{formatoARS(x.precio)}</span></li>)}
              </ul>
            </Tarjeta>
          )}
        </div>

        <div className="space-y-6">
          <Tarjeta titulo="Stock">
            <p className="text-3xl font-bold">{formatoCantidad(p.stockActual)} <span className="text-base font-normal text-slate-500">{p.unidad.toLowerCase()}</span></p>
            <p className="mt-1 text-sm text-slate-600">Mínimo: {formatoCantidad(p.stockMinimo)} {bajo && <Insignia tono="rojo">Bajo el mínimo</Insignia>}</p>
          </Tarjeta>
          {verCostos && (
            <Tarjeta titulo="Costo y margen">
              <p className="text-sm text-slate-600">Costo: <span className="font-semibold text-slate-900">{formatoARS(p.costo)}</span></p>
              <ul className="mt-2 space-y-1 text-sm">
                {p.precios.map((x) => {
                  const m = margenDePrecio(p.costo, x.precio);
                  return (
                    <li key={x.id} className="flex justify-between gap-2">
                      <span>{x.lista.nombre}{x.fijo && <span className="text-xs text-slate-400"> (manual)</span>}</span>
                      <span>{formatoARS(x.precio)}{m && <span className="ml-2 text-xs text-slate-500">+{m.toString()}%</span>}</span>
                    </li>
                  );
                })}
              </ul>
            </Tarjeta>
          )}
        </div>
      </div>

      <Tarjeta titulo="Historial de stock" className="mt-6 !p-0" >
        <Tabla>
          <thead>
            <tr><Th>Fecha</Th><Th>Movimiento</Th><Th className="text-right">Cantidad</Th><Th className="text-right">Saldo</Th><Th>Usuario</Th><Th className="hidden md:table-cell">Motivo</Th></tr>
          </thead>
          <tbody>
            {movimientos.length === 0 && <tr><Td colSpan={6} className="py-6 text-center text-slate-500">Todavía no hay movimientos.</Td></tr>}
            {movimientos.map((m) => (
              <tr key={m.id}>
                <Td className="whitespace-nowrap">{formatoFechaHora(m.creadoEn)}</Td>
                <Td>{TIPO_MOV[m.tipo]}</Td>
                <Td className={`text-right ${m.cantidad.isNegative() ? "text-red-600" : "text-emerald-700"}`}>{m.cantidad.isNegative() ? "" : "+"}{formatoCantidad(m.cantidad)}</Td>
                <Td className="text-right font-medium">{formatoCantidad(m.saldo)}</Td>
                <Td>{m.usuario.nombre}</Td>
                <Td className="hidden text-slate-600 md:table-cell">{m.motivo ?? ""}</Td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      </Tarjeta>
    </>
  );
}
