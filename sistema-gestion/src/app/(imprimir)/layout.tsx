import { requerirUsuario } from "@/lib/sesion";
import { BotonImprimir } from "./boton-imprimir";

export const dynamic = "force-dynamic";

/** Vistas de impresión: sin menú, fondo blanco; el botón "Imprimir" se oculta al imprimir. */
export default async function LayoutImprimir({ children }: { children: React.ReactNode }) {
  await requerirUsuario();
  return (
    <div className="min-h-screen bg-white text-black print:bg-white">
      <style>{`@media print { body { background: #fff !important; } .no-imprimir { display: none !important; } } `}</style>
      <div className="no-imprimir sticky top-0 flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2">
        <BotonImprimir />
      </div>
      <div className="p-4 print:p-0">{children}</div>
    </div>
  );
}
