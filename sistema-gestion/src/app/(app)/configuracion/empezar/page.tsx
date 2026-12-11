import { db } from "@/lib/db";
import { EncabezadoPagina, Tarjeta } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fecha";
import { FormularioBorrar, FormularioConfirmar } from "./formularios";

export const metadata = { title: "Empezar a usarlo" };
export const dynamic = "force-dynamic";

export default async function Empezar() {
  const config = await db.configuracion.findUnique({ where: { id: 1 } });
  const [productos, ventas] = await Promise.all([db.producto.count(), db.venta.count()]);
  const enUso = config?.puestaEnMarchaEn;
  return (
    <div className="max-w-3xl space-y-4">
      <EncabezadoPagina titulo="Empezar a usarlo" descripcion="Para dejar el sistema limpio antes de trabajar de verdad." />
      {enUso ? (
        <Tarjeta titulo="El sistema ya está en uso">
          <p className="text-sm text-slate-700">Se confirmó el {formatoFechaHora(enUso)}. Desde ese momento los datos no se pueden borrar (solo anular), para que nada se pierda por error.</p>
        </Tarjeta>
      ) : (
        <>
          <Tarjeta titulo="1. Borrar los datos de prueba">
            <p className="mb-2 text-sm text-slate-700">Ahora mismo hay <strong>{productos}</strong> productos y <strong>{ventas}</strong> ventas cargados. Si son de prueba, podés dejar todo vacío.</p>
            <div className="mb-3 grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg border border-red-200 bg-red-50 p-3"><strong>Se borra</strong><ul className="ml-4 list-disc"><li>Productos, categorías y marcas</li><li>Proveedores y clientes</li><li>Ventas, presupuestos y compras</li><li>Cajas, gastos y movimientos</li></ul></div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3"><strong>Se conserva</strong><ul className="ml-4 list-disc"><li>Usuarios y contraseñas</li><li>Datos del negocio</li><li>Medios de pago y comisiones</li><li>Listas de precios</li></ul></div>
            </div>
            <p className="mb-3 text-sm font-medium text-red-800">No se puede deshacer. Antes, si querés, descargá tus datos en Excel (pestaña «Copias de seguridad»).</p>
            <FormularioBorrar />
          </Tarjeta>
          <Tarjeta titulo="2. Cuando termines de probar">
            <p className="mb-3 text-sm text-slate-700">Al confirmar, <strong>el borrado queda bloqueado para siempre</strong>: desde ahí los datos solo se anulan, nunca se borran. Hacelo después de cargar tus productos y revisar que todo esté bien.</p>
            <FormularioConfirmar />
          </Tarjeta>
        </>
      )}
    </div>
  );
}
