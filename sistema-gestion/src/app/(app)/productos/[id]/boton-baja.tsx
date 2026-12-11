"use client";

import { useActionState } from "react";
import { cambiarEstadoProducto } from "../actions";
import { Boton } from "@/components/ui";

export function BotonBaja({ id, activo }: { id: number; activo: boolean }) {
  const [estado, accion, pendiente] = useActionState(cambiarEstadoProducto, {});
  return (
    <form
      action={accion}
      onSubmit={(e) => {
        if (activo && !confirm("¿Dar de baja este producto? Deja de aparecer en ventas pero conserva su historial.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="activo" value={String(!activo)} />
      <Boton type="submit" variante={activo ? "peligro" : "primario"} disabled={pendiente}>{activo ? "Dar de baja" : "Reactivar"}</Boton>
      {estado.mensaje && !estado.ok && <span className="ml-2 text-sm text-red-600">{estado.mensaje}</span>}
    </form>
  );
}
