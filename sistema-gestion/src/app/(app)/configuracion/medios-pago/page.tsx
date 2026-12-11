import { db } from "@/lib/db";
import { BotonEnviar, Campo, Casilla, EncabezadoPagina, Formulario, Input, Insignia, Select, Tarjeta } from "@/components/ui";
import { guardarMedioPago } from "./actions";

export const metadata = { title: "Medios de pago" };

const TIPOS = [
  ["EFECTIVO", "Efectivo"],
  ["DEBITO", "Débito"],
  ["CREDITO", "Crédito"],
  ["TRANSFERENCIA", "Transferencia"],
  ["QR", "Mercado Pago / QR"],
  ["CUENTA_CORRIENTE", "Cuenta corriente"],
] as const;

const opciones = TIPOS.map(([v, e]) => (
  <option key={v} value={v}>{e}</option>
));

export default async function PaginaMediosPago() {
  const medios = await db.medioPago.findMany({ orderBy: [{ orden: "asc" }, { nombre: "asc" }] });
  return (
    <>
      <EncabezadoPagina titulo="Medios de pago" descripcion="La comisión es lo que le cobra el posnet o Mercado Pago al negocio: se descuenta de la ganancia, no cambia el precio. El recargo, en cambio, se suma al precio que paga el cliente (dejalo en 0 si lo absorbe el negocio)." />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-3">
          {medios.map((m) => (
            <Tarjeta key={m.id}>
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{m.nombre}</span>
                  <span className="flex items-center gap-2">
                    <Insignia>{TIPOS.find(([v]) => v === m.tipo)?.[1]}</Insignia>
                    {!m.comisionPorcentaje.isZero() && <Insignia tono="azul">Comisión {m.comisionPorcentaje.toString()}%</Insignia>}
                    {!m.recargoPorcentaje.isZero() && <Insignia tono="amarillo">Recargo {m.recargoPorcentaje.toString()}%</Insignia>}
                    {!m.activo && <Insignia tono="rojo">Inactivo</Insignia>}
                  </span>
                </summary>
                <Formulario accion={guardarMedioPago} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                  <input type="hidden" name="id" value={m.id} />
                  <Campo etiqueta="Nombre" nombre="nombre"><Input name="nombre" defaultValue={m.nombre} required /></Campo>
                  <Campo etiqueta="Tipo" nombre="tipo"><Select name="tipo" defaultValue={m.tipo}>{opciones}</Select></Campo>
                  <Campo etiqueta="Comisión que cobra el medio (%)" nombre="comision" ayuda="Ej.: lo que descuenta Mercado Pago por cada cobro con el posnet."><Input name="comision" defaultValue={m.comisionPorcentaje.toString()} inputMode="decimal" /></Campo>
                  <Campo etiqueta="Recargo al cliente (%)" nombre="recargo" ayuda="Se suma al precio. Dejá 0 si no se cobra de más."><Input name="recargo" defaultValue={m.recargoPorcentaje.toString()} inputMode="decimal" /></Campo>
                  <Campo etiqueta="Orden en pantalla" nombre="orden"><Input name="orden" type="number" min={0} defaultValue={m.orden} /></Campo>
                  <div className="sm:col-span-2"><Casilla nombre="activo" etiqueta="Activo" defaultChecked={m.activo} /></div>
                  <div><BotonEnviar>Guardar</BotonEnviar></div>
                </Formulario>
              </details>
            </Tarjeta>
          ))}
        </div>
        <Tarjeta titulo="Nuevo medio de pago" className="h-fit">
          <Formulario accion={guardarMedioPago} alExito="reiniciar" className="space-y-3">
            <Campo etiqueta="Nombre" nombre="nombre"><Input name="nombre" required /></Campo>
            <Campo etiqueta="Tipo" nombre="tipo"><Select name="tipo" defaultValue="TRANSFERENCIA">{opciones}</Select></Campo>
            <Campo etiqueta="Comisión que cobra el medio (%)" nombre="comision"><Input name="comision" defaultValue="0" inputMode="decimal" /></Campo>
            <Campo etiqueta="Recargo al cliente (%)" nombre="recargo"><Input name="recargo" defaultValue="0" inputMode="decimal" /></Campo>
            <Campo etiqueta="Orden en pantalla" nombre="orden"><Input name="orden" type="number" min={0} defaultValue={medios.length + 1} /></Campo>
            <BotonEnviar>Crear</BotonEnviar>
          </Formulario>
        </Tarjeta>
      </div>
    </>
  );
}
