import Link from "next/link";
import { redirect } from "next/navigation";
import { requerirUsuario } from "@/lib/sesion";
import { EncabezadoPagina, Tarjeta } from "@/components/ui";
import { GRUPOS_REPORTE, reportesDisponibles } from "@/lib/reportes";

export const metadata = { title: "Reportes" };

export default async function Reportes() {
  const u = await requerirUsuario();
  if (u.rol === "VENDEDOR") redirect("/reportes/mis-ventas");
  const lista = reportesDisponibles(u.rol);
  return (
    <>
      <EncabezadoPagina titulo="Reportes" descripcion="Elegí qué querés ver. En cada uno podés cambiar las fechas, imprimirlo o bajarlo a Excel." />
      <div className="grid gap-4 lg:grid-cols-2">
        {GRUPOS_REPORTE.map((g) => {
          const items = lista.filter((r) => r.grupo === g);
          if (items.length === 0) return null;
          return (
            <Tarjeta key={g} titulo={g}>
              <ul className="space-y-3">
                {items.map((r) => (
                  <li key={r.clave}>
                    <Link href={`/reportes/${r.clave}`} className="font-medium text-marca-700 hover:underline">{r.titulo}</Link>
                    <p className="text-sm text-slate-600">{r.descripcion}</p>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          );
        })}
        <Tarjeta titulo="Gastos">
          <p className="text-sm text-slate-600">Cargá alquiler, servicios, sueldos e impuestos para que el reporte de ganancia los descuente.</p>
          <Link href="/gastos" className="mt-2 inline-block text-sm font-medium text-marca-700 hover:underline">Ir a Gastos</Link>
        </Tarjeta>
      </div>
    </>
  );
}
