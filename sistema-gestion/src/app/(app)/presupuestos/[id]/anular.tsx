"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { anularPresupuestoAccion } from "../../ventas/actions";
import { Boton } from "@/components/ui";

export function AnularPresupuesto({ id }: { id: number }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();
  return (
    <div>
      <Boton
        variante="secundario"
        disabled={pendiente}
        onClick={() => {
          if (!confirm("¿Anular este presupuesto?")) return;
          empezar(async () => {
            const r = await anularPresupuestoAccion(id);
            if (r.ok) router.refresh();
            else setError(r.mensaje);
          });
        }}
      >
        Anular presupuesto
      </Boton>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
