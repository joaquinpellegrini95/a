import Link from "next/link";
import { BarChart3, FileText, Receipt, Settings, Store, Truck, UserCircle, Users, Wallet } from "lucide-react";
import { signOut } from "@/auth";
import { requerirUsuario } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { EncabezadoPagina } from "@/components/ui";

export const metadata = { title: "Más" };

export default async function PaginaMas() {
  const u = await requerirUsuario();
  const enlaces = [
    { href: "/ventas", texto: "Historial de ventas", Icono: Receipt },
    { href: "/presupuestos", texto: "Presupuestos", Icono: FileText },
    { href: "/clientes", texto: "Clientes y cuenta corriente", Icono: Users },
    ...(puede(u.rol, "cargarComprasAjustarStock") ? [{ href: "/compras", texto: "Compras", Icono: Truck }] : []),
    ...(puede(u.rol, "editarProductos") ? [{ href: "/proveedores", texto: "Proveedores", Icono: Store }] : []),
    u.rol === "VENDEDOR" ? { href: "/reportes/mis-ventas", texto: "Mis ventas de hoy", Icono: BarChart3 } : { href: "/reportes", texto: "Reportes", Icono: BarChart3 },
    ...(puede(u.rol, "verCostos") ? [{ href: "/gastos", texto: "Gastos", Icono: Wallet }] : []),
    ...(puede(u.rol, "gestionarUsuariosYConfiguracion") ? [{ href: "/configuracion", texto: "Configuración", Icono: Settings }] : []),
    { href: "/cuenta", texto: "Mi cuenta", Icono: UserCircle },
  ];
  return (
    <div className="mx-auto max-w-md">
      <EncabezadoPagina titulo="Más opciones" />
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {enlaces.map(({ href, texto, Icono }) => (
          <li key={href}>
            <Link href={href} className="flex items-center gap-3 px-4 py-4 text-base font-medium text-slate-800 hover:bg-slate-50">
              <Icono className="h-5 w-5 text-slate-500" /> {texto}
            </Link>
          </li>
        ))}
      </ul>
      <form
        className="mt-4"
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      >
        <button type="submit" className="w-full rounded-xl border border-slate-300 bg-white py-3 text-sm font-medium text-slate-700 hover:bg-slate-50">Cerrar sesión</button>
      </form>
    </div>
  );
}
