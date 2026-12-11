import Link from "next/link";
import { requerirPermisoPagina } from "@/lib/sesion";
import { listarDeudores, totalDeuda } from "@/lib/deudores";
import { formatoARS } from "@/lib/dinero";
import { formatoFecha } from "@/lib/fecha";
import { EncabezadoPagina, EnlaceBoton, Tabla, Tarjeta, Td, Th } from "@/components/ui";

export const metadata = { title: "Deudores" };

export default async function PaginaDeudores({ searchParams }: { searchParams: Promise<{ orden?: string }> }) {
  await requerirPermisoPagina("vender");
  const orden = (await searchParams).orden === "antiguedad" ? "antiguedad" : "saldo";
  const lista = await listarDeudores();
  lista.sort((a, b) => (orden === "saldo" ? b.saldo.comparedTo(a.saldo) : (a.desde?.getTime() ?? 0) - (b.desde?.getTime() ?? 0)));
  const total = totalDeuda(lista);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <EncabezadoPagina titulo="Deudores" descripcion={`${lista.length} clientes deben en total ${formatoARS(total)}.`} acciones={<EnlaceBoton href="/clientes">← Clientes</EnlaceBoton>} />
      <div className="flex gap-2 text-sm">
        <Link href="/clientes/deudores" className={orden === "saldo" ? "font-semibold text-marca-700" : "text-slate-600 hover:underline"}>Ordenar por saldo</Link>·
        <Link href="/clientes/deudores?orden=antiguedad" className={orden === "antiguedad" ? "font-semibold text-marca-700" : "text-slate-600 hover:underline"}>Ordenar por antigüedad</Link>
      </div>
      <Tarjeta>
        {lista.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Nadie debe nada. 🎉</p>
        ) : (
          <Tabla>
            <thead><tr><Th>Cliente</Th><Th>Teléfono</Th><Th>Debe desde</Th><Th className="text-right">Saldo</Th></tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id}>
                  <Td><Link className="font-medium text-marca-700 hover:underline" href={`/clientes/${c.id}`}>{c.nombre}</Link></Td>
                  <Td>{c.telefono ?? "—"}</Td>
                  <Td>{c.desde ? formatoFecha(c.desde) : "—"}</Td>
                  <Td className="text-right font-semibold text-red-700">{formatoARS(c.saldo)}</Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </div>
  );
}
