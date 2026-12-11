"use client";

import { BotonEnviar, Campo, Casilla, Formulario, Input, Select } from "@/components/ui";
import { CATEGORIAS_GASTO } from "@/lib/gastos-categorias";
import { registrarGastoAccion } from "./actions";

export function FormularioGasto({ hoy, hayCaja }: { hoy: string; hayCaja: boolean }) {
  return (
    <Formulario accion={registrarGastoAccion} alExito="reiniciar" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Campo etiqueta="Fecha" nombre="fecha"><Input type="date" name="fecha" defaultValue={hoy} /></Campo>
      <Campo etiqueta="Categoría" nombre="categoria">
        <Select name="categoria" defaultValue="">
          <option value="" disabled>Elegí…</option>
          {CATEGORIAS_GASTO.map((c) => <option key={c.valor} value={c.valor}>{c.etiqueta}</option>)}
        </Select>
      </Campo>
      <Campo etiqueta="Monto" nombre="monto"><Input name="monto" inputMode="decimal" placeholder="0,00" /></Campo>
      <Campo etiqueta="Detalle" nombre="descripcion"><Input name="descripcion" placeholder="Ej.: Factura de luz" /></Campo>
      <div className="sm:col-span-2 lg:col-span-4">
        <Casilla nombre="sacarDeCaja" etiqueta="Lo pagué en efectivo de la caja" ayuda={hayCaja ? "Se descuenta de tu caja abierta para que el cierre cierre bien." : "Necesitás tener la caja abierta para marcar esto."} />
      </div>
      <div className="sm:col-span-2 lg:col-span-4"><BotonEnviar>Registrar gasto</BotonEnviar></div>
    </Formulario>
  );
}
