import { db } from "@/lib/db";
import { EncabezadoPagina, Tarjeta } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fecha";

export const metadata = { title: "Copias de seguridad" };
export const dynamic = "force-dynamic";

export default async function Copias() {
  const ultima = await db.auditoria.findFirst({ where: { accion: "descarga_de_datos" }, orderBy: { id: "desc" }, include: { usuario: true } });
  return (
    <div className="max-w-3xl space-y-4">
      <EncabezadoPagina titulo="Copias de seguridad" descripcion="Tus datos están guardados en la base de datos del servicio contratado. Acá tenés cómo protegerlos." />

      <Tarjeta titulo="1. Descargar tus datos en Excel">
        <p className="mb-3 text-sm text-slate-700">
          Un solo archivo con productos, clientes, proveedores, ventas, compras, gastos y la caja. Sirve para tener tus datos en tu computadora y para consultarlos en Excel.
          Hacelo una vez por semana y guardalo en un lugar seguro (el archivo tiene datos de tus clientes: no lo compartas).
        </p>
        <a href="/api/datos/exportar" className="inline-flex items-center justify-center rounded-lg bg-marca-600 px-4 py-2 text-sm font-semibold text-white hover:bg-marca-700">Descargar mis datos (Excel)</a>
        <p className="mt-2 text-xs text-slate-500">
          {ultima ? `Última descarga: ${formatoFechaHora(ultima.creadoEn)} por ${ultima.usuario?.nombre ?? "—"}.` : "Todavía no se descargó ninguna."}
        </p>
      </Tarjeta>

      <Tarjeta titulo="2. Copia automática del servicio (la que restaura todo)">
        <p className="text-sm text-slate-700">
          La base de datos (Neon) guarda sola un historial de cambios y permite volver atrás a un momento anterior: <strong>Neon → tu proyecto → Backup &amp; Restore</strong> (en el plan gratuito
          alcanza unas horas hacia atrás; en los planes pagos, varios días). Si pasa algo grave, ahí se restaura a la hora anterior al problema sin perder el resto.
        </p>
        <p className="mt-2 text-sm text-slate-700">Quien administra el sistema también puede sacar una copia completa con <code className="rounded bg-slate-100 px-1">scripts/backup.sh</code> y restaurarla con <code className="rounded bg-slate-100 px-1">scripts/restore.sh</code> (ver el README).</p>
      </Tarjeta>
    </div>
  );
}
