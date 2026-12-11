"use client";

import { createContext, useActionState, useContext, useTransition } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { EstadoForm } from "@/lib/acciones";

type Variante = "primario" | "secundario" | "peligro" | "fantasma";

const VARIANTES: Record<Variante, string> = {
  primario: "bg-marca-600 text-white hover:bg-marca-700 disabled:bg-marca-600/50",
  secundario: "bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 disabled:opacity-50",
  peligro: "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-600/50",
  fantasma: "text-slate-700 hover:bg-slate-100 disabled:opacity-50",
};

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-500 disabled:cursor-not-allowed";

export function Boton({ variante = "primario", className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return <button className={cn(BASE, VARIANTES[variante], className)} {...props} />;
}

export function BotonEnviar({ children, variante = "primario", className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  const pending = useContext(ContextoPendiente);
  return (
    <button type="submit" disabled={pending || props.disabled} className={cn(BASE, VARIANTES[variante], className)} {...props}>
      {pending ? "Guardando…" : children}
    </button>
  );
}

export function EnlaceBoton({ href, variante = "secundario", className, children }: { href: string; variante?: Variante; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn(BASE, VARIANTES[variante], className)}>
      {children}
    </Link>
  );
}

const CAMPO =
  "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm placeholder:text-slate-400 focus:border-marca-500 focus:outline-none focus:ring-2 focus:ring-marca-500/30 disabled:bg-slate-100";

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CAMPO, className)} {...props} />;
}
export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(CAMPO, className)} {...props} />;
}
export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(CAMPO, className)} {...props} />;
}

const ContextoErrores = createContext<Record<string, string>>({});
const ContextoPendiente = createContext(false);

/**
 * Formulario con acción de servidor: muestra el mensaje general y los errores por campo (<Campo nombre="...">).
 * Se envía con onSubmit (no con action=) para que React NO borre lo que la persona ya escribió cuando hay un error.
 */
export function Formulario({
  accion,
  inicial = {},
  className,
  children,
  alExito,
}: {
  accion: (prev: EstadoForm, fd: FormData) => Promise<EstadoForm>;
  inicial?: EstadoForm;
  className?: string;
  children: React.ReactNode;
  alExito?: "reiniciar";
}) {
  const [estado, enviar] = useActionState(async (prev: EstadoForm, fd: FormData) => ({ ...(await accion(prev, fd)), _n: Date.now() }) as EstadoForm & { _n: number }, inicial);
  const [pendiente, empezar] = useTransition();
  const clave = alExito === "reiniciar" && estado.ok ? (estado as { _n?: number })._n : "f";
  return (
    <ContextoErrores.Provider value={estado.errores ?? {}}>
      <ContextoPendiente.Provider value={pendiente}>
        <form
          key={clave}
          className={className}
          onSubmit={(e) => {
            e.preventDefault();
            const enviador = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
            const fd = enviador?.name ? new FormData(e.currentTarget, enviador) : new FormData(e.currentTarget);
            empezar(() => enviar(fd));
          }}
        >
          {children}
          <Mensaje estado={estado} />
        </form>
      </ContextoPendiente.Provider>
    </ContextoErrores.Provider>
  );
}

export function Campo({ etiqueta, nombre, error: errorProp, ayuda, className, children }: { etiqueta: string; nombre?: string; error?: string; ayuda?: string; className?: string; children: React.ReactNode }) {
  const errores = useContext(ContextoErrores);
  const error = errorProp ?? (nombre ? errores[nombre] : undefined);
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-sm font-medium text-slate-700">{etiqueta}</span>
      {children}
      {ayuda && !error && <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}

export function Casilla({ nombre, etiqueta, defaultChecked, ayuda }: { nombre: string; etiqueta: string; defaultChecked?: boolean; ayuda?: string }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name={nombre} defaultChecked={defaultChecked} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-marca-600" />
      <span>
        <span className="font-medium text-slate-700">{etiqueta}</span>
        {ayuda && <span className="block text-xs text-slate-500">{ayuda}</span>}
      </span>
    </label>
  );
}

export function Tarjeta({ titulo, acciones, className, children }: { titulo?: string; acciones?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("rounded-xl border border-slate-200 bg-white shadow-sm", className)}>
      {(titulo || acciones) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          {titulo && <h2 className="font-semibold text-slate-900">{titulo}</h2>}
          {acciones}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Insignia({ tono = "gris", children }: { tono?: "gris" | "verde" | "rojo" | "amarillo" | "azul"; children: React.ReactNode }) {
  const t = {
    gris: "bg-slate-100 text-slate-700",
    verde: "bg-emerald-100 text-emerald-800",
    rojo: "bg-red-100 text-red-800",
    amarillo: "bg-amber-100 text-amber-800",
    azul: "bg-marca-100 text-marca-700",
  }[tono];
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", t)}>{children}</span>;
}

export function Mensaje({ estado }: { estado: EstadoForm }) {
  if (!estado.mensaje) return null;
  return (
    <p role={estado.ok ? "status" : "alert"} className={cn("rounded-lg px-3 py-2 text-sm", estado.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>
      {estado.mensaje}
    </p>
  );
}

export function EncabezadoPagina({ titulo, descripcion, acciones }: { titulo: string; descripcion?: string; acciones?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-slate-600">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </div>
  );
}

export function Tabla({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full text-left text-sm">{children}</table>
    </div>
  );
}
export const Th = ({ className, ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) => (
  <th className={cn("whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600", className)} {...p} />
);
export const Td = ({ className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn("border-b border-slate-100 px-3 py-2 align-middle", className)} {...p} />
);

export function Paginacion({ pagina, totalPaginas, ruta, params }: { pagina: number; totalPaginas: number; ruta: string; params: Record<string, string | undefined> }) {
  if (totalPaginas <= 1) return null;
  const hrefDe = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    q.set("pagina", String(p));
    return `${ruta}?${q.toString()}`;
  };
  return (
    <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Paginación">
      <EnlaceBoton href={hrefDe(Math.max(1, pagina - 1))} className={pagina <= 1 ? "pointer-events-none opacity-50" : ""}>
        ← Anterior
      </EnlaceBoton>
      <span className="text-slate-600">
        Página {pagina} de {totalPaginas}
      </span>
      <EnlaceBoton href={hrefDe(Math.min(totalPaginas, pagina + 1))} className={pagina >= totalPaginas ? "pointer-events-none opacity-50" : ""}>
        Siguiente →
      </EnlaceBoton>
    </nav>
  );
}
