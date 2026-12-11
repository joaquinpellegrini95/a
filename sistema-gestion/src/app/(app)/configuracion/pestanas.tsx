"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const PESTANAS = [
  { href: "/configuracion/negocio", etiqueta: "Negocio" },
  { href: "/configuracion/usuarios", etiqueta: "Usuarios y roles" },
  { href: "/configuracion/medios-pago", etiqueta: "Medios de pago" },
  { href: "/configuracion/listas-precios", etiqueta: "Listas de precios" },
  { href: "/configuracion/copias", etiqueta: "Copias de seguridad" },
  { href: "/configuracion/empezar", etiqueta: "Empezar a usarlo" },
];

export function PestanasConfiguracion() {
  const pathname = usePathname();
  return (
    <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Configuración">
      {PESTANAS.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", pathname === p.href ? "border-marca-600 text-marca-700" : "border-transparent text-slate-600 hover:text-slate-900")}
        >
          {p.etiqueta}
        </Link>
      ))}
    </nav>
  );
}
