import Link from "next/link";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { EncabezadoPagina, Insignia, Tarjeta } from "@/components/ui";
import { formatoCantidad } from "@/lib/dinero";

export const metadata = { title: "Inicio" };

export default async function Inicio({ searchParams }: { searchParams: Promise<{ sin_permiso?: string }> }) {
  const u = await requerirUsuario();
  const { sin_permiso } = await searchParams;

  const [productos, bajoStock, usuarios] = await Promise.all([
    db.producto.count({ where: { activo: true } }),
    db.$queryRaw<{ id: number; codigo: string; nombre: string; stockActual: string; stockMinimo: string }[]>`
      SELECT id, codigo, nombre, "stockActual"::text, "stockMinimo"::text FROM productos
      WHERE activo = true AND "stockActual" < "stockMinimo" ORDER BY ("stockMinimo" - "stockActual") DESC LIMIT 8`,
    puede(u.rol, "gestionarUsuariosYConfiguracion") ? db.usuario.count({ where: { activo: true } }) : Promise.resolve(null),
  ]);

  return (
    <>
      <EncabezadoPagina titulo={`Hola, ${u.nombre.split(" ")[0]}`} descripcion="Resumen del negocio. Las ventas, la caja y los reportes se habilitan en las próximas etapas." />
      {sin_permiso && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Tu rol no tiene permiso para entrar a esa sección.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Tarjeta titulo="Productos activos">
          <p className="text-3xl font-bold">{productos}</p>
          <Link href="/productos" className="text-sm text-marca-700 hover:underline">Ver productos</Link>
        </Tarjeta>
        {usuarios !== null && (
          <Tarjeta titulo="Usuarios activos">
            <p className="text-3xl font-bold">{usuarios}</p>
            <Link href="/configuracion/usuarios" className="text-sm text-marca-700 hover:underline">Administrar usuarios</Link>
          </Tarjeta>
        )}
        <Tarjeta titulo="Productos bajo el stock mínimo" className="sm:col-span-2 lg:col-span-1">
          {bajoStock.length === 0 ? (
            <p className="text-sm text-slate-600">Todo en orden: ningún producto está por debajo del mínimo.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {bajoStock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <Link href={`/productos/${p.id}`} className="truncate hover:underline">{p.nombre}</Link>
                  <Insignia tono="rojo">{formatoCantidad(p.stockActual)} / {formatoCantidad(p.stockMinimo)}</Insignia>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </>
  );
}
