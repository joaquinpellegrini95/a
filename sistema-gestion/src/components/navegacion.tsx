"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Package, Settings, UserCircle, ShoppingCart, Landmark, Users, Truck, BarChart3, FileText, Receipt, Store, Menu, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ItemNav {
  href: string;
  etiqueta: string;
  icono: "inicio" | "productos" | "config" | "cuenta" | "ventas" | "caja" | "clientes" | "compras" | "reportes" | "historial" | "presupuestos" | "proveedores" | "gastos" | "mas";
  etapa?: number; // si está presente, el módulo todavía no está disponible
  movil?: boolean;
}

const ICONOS = {
  inicio: Home,
  productos: Package,
  config: Settings,
  cuenta: UserCircle,
  ventas: ShoppingCart,
  caja: Landmark,
  clientes: Users,
  compras: Truck,
  reportes: BarChart3,
  historial: Receipt,
  presupuestos: FileText,
  proveedores: Store,
  gastos: Wallet,
  mas: Menu,
};

function activo(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

/** El ítem más específico gana: en /ventas/nueva se marca «Vender» y no también «Ventas». */
function activoEntre(pathname: string, hrefs: string[], href: string) {
  if (!activo(pathname, href)) return false;
  return !hrefs.some((h) => h.length > href.length && activo(pathname, h));
}

export function MenuLateral({ items }: { items: ItemNav[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Menú principal" className="space-y-1">
      {items.map((it) => {
        const Icono = ICONOS[it.icono];
        const base = "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium";
        if (it.etapa) {
          return (
            <div key={it.href} className={cn(base, "cursor-not-allowed text-slate-400")} title={`Disponible en la etapa ${it.etapa}`}>
              <Icono className="h-5 w-5" />
              <span className="flex-1">{it.etiqueta}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">Etapa {it.etapa}</span>
            </div>
          );
        }
        return (
          <Link key={it.href} href={it.href} className={cn(base, activoEntre(pathname, items.map((i) => i.href), it.href) ? "bg-marca-50 text-marca-700" : "text-slate-700 hover:bg-slate-100")}>
            <Icono className="h-5 w-5" />
            {it.etiqueta}
          </Link>
        );
      })}
    </nav>
  );
}

export function MenuInferior({ items }: { items: ItemNav[] }) {
  const pathname = usePathname();
  const visibles = [...items.filter((i) => i.movil && !i.etapa), { href: "/mas", etiqueta: "Más", icono: "mas" as const }];
  return (
    <nav aria-label="Menú principal" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white md:hidden">
      {visibles.map((it) => {
        const Icono = ICONOS[it.icono];
        return (
          <Link key={it.href} href={it.href} className={cn("flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium", activoEntre(pathname, visibles.map((i) => i.href), it.href) ? "text-marca-700" : "text-slate-500")}>
            <Icono className="h-5 w-5" />
            {it.etiqueta}
          </Link>
        );
      })}
    </nav>
  );
}
