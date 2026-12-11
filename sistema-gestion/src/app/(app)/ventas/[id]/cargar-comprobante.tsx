"use client";

import { BotonEnviar, Campo, Formulario, Input, Select } from "@/components/ui";
import { TIPOS_COMPROBANTE } from "@/lib/comprobantes-tipos";
import { cargarComprobanteAccion } from "../actions";

/** Para anotar la factura que se emitió por fuera (ARCA u otro sistema) después de hacer la venta. */
export function CargarComprobante({ ventaId }: { ventaId: number }) {
  return (
    <details className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
      <summary className="cursor-pointer font-medium text-slate-700">Cargar el comprobante emitido por fuera</summary>
      <Formulario accion={cargarComprobanteAccion} className="mt-3 grid gap-3 sm:grid-cols-4">
        <input type="hidden" name="ventaId" value={ventaId} />
        <Campo etiqueta="Tipo" nombre="tipo">
          <Select name="tipo" defaultValue="">
            <option value="" disabled>Elegí…</option>
            {TIPOS_COMPROBANTE.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
          </Select>
        </Campo>
        <Campo etiqueta="Punto de venta" nombre="puntoVenta"><Input name="puntoVenta" inputMode="numeric" placeholder="0001" /></Campo>
        <Campo etiqueta="Número" nombre="numero"><Input name="numero" placeholder="00001234" /></Campo>
        <div className="flex items-end"><BotonEnviar>Guardar</BotonEnviar></div>
        <p className="text-xs text-slate-500 sm:col-span-4">Una vez cargado no se puede cambiar.</p>
      </Formulario>
    </details>
  );
}
