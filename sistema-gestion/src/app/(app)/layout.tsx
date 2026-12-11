import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/auth";
import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { puede, ETIQUETA_ROL } from "@/lib/permisos";
import { MenuInferior, MenuLateral, type ItemNav } from "@/components/navegacion";

export const dynamic = "force-dynamic";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const u = await requerirUsuario();
  const config = await db.configuracion.findUnique({ where: { id: 1 } });

  const items: ItemNav[] = [
    { href: "/", etiqueta: "Inicio", icono: "inicio", movil: true },
    { href: "/ventas/nueva", etiqueta: "Vender", icono: "ventas", movil: true },
    { href: "/caja", etiqueta: "Caja", icono: "caja", movil: true },
    { href: "/ventas", etiqueta: "Ventas", icono: "historial" },
    { href: "/presupuestos", etiqueta: "Presupuestos", icono: "presupuestos" },
    { href: "/productos", etiqueta: "Productos", icono: "productos", movil: true },
    ...(puede(u.rol, "editarProductos") ? [{ href: "/proveedores", etiqueta: "Proveedores", icono: "proveedores" } as ItemNav] : []),
    { href: "/clientes", etiqueta: "Clientes", icono: "clientes" },
    ...(puede(u.rol, "cargarComprasAjustarStock") ? [{ href: "/compras", etiqueta: "Compras", icono: "compras" } as ItemNav] : []),
    ...(u.rol === "VENDEDOR" ? [{ href: "/reportes/mis-ventas", etiqueta: "Mis ventas", icono: "reportes" } as ItemNav] : [{ href: "/reportes", etiqueta: "Reportes", icono: "reportes" } as ItemNav]),
    ...(puede(u.rol, "verCostos") ? [{ href: "/gastos", etiqueta: "Gastos", icono: "gastos" } as ItemNav] : []),
    ...(puede(u.rol, "gestionarUsuariosYConfiguracion") ? [{ href: "/configuracion", etiqueta: "Configuración", icono: "config" } as ItemNav] : []),
    { href: "/cuenta", etiqueta: "Mi cuenta", icono: "cuenta" },
  ];


  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white p-4 md:block">
        <div className="mb-6 px-3">
          <p className="truncate text-base font-bold text-slate-900">{config?.nombreNegocio ?? "Mi comercio"}</p>
          <p className="text-xs text-slate-500">Sistema de gestión</p>
        </div>
        <MenuLateral items={items} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5">
          <p className="truncate text-sm font-semibold md:hidden">{config?.nombreNegocio ?? "Mi comercio"}</p>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link href="/cuenta" className="text-right leading-tight hover:underline">
              <span className="block font-medium text-slate-900">{u.nombre}</span>
              <span className="block text-xs text-slate-500">{ETIQUETA_ROL[u.rol]}</span>
            </Link>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button type="submit" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Cerrar sesión" title="Cerrar sesión">
                <LogOut className="h-5 w-5" />
              </button>
            </form>
          </div>
        </header>
        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6">{children}</main>
      </div>
      <MenuInferior items={items} />
    </div>
  );
}
