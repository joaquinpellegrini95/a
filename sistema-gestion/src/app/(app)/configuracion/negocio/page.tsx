import { db } from "@/lib/db";
import { guardarNegocio } from "./actions";
import { BotonEnviar, Campo, Casilla, EncabezadoPagina, Formulario, Input, Select, Tarjeta } from "@/components/ui";

export const metadata = { title: "Configuración del negocio" };

export default async function PaginaNegocio() {
  const c = await db.configuracion.findUnique({ where: { id: 1 } });
  return (
    <>
      <EncabezadoPagina titulo="Datos del negocio" descripcion="Aparecen en los comprobantes internos y definen las reglas de venta." />
      <Formulario accion={guardarNegocio} className="grid max-w-3xl gap-4">
        <Tarjeta titulo="Datos fiscales y de contacto" className="grid">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Nombre del negocio" nombre="nombreNegocio" className="sm:col-span-2">
              <Input name="nombreNegocio" defaultValue={c?.nombreNegocio} required />
            </Campo>
            <Campo etiqueta="CUIT" nombre="cuit" ayuda="Opcional por ahora; se usará al emitir factura electrónica.">
              <Input name="cuit" defaultValue={c?.cuit ?? ""} inputMode="numeric" placeholder="20-12345678-9" />
            </Campo>
            <Campo etiqueta="Condición frente al IVA" nombre="condicionIva">
              <Select name="condicionIva" defaultValue={c?.condicionIva ?? "MONOTRIBUTO"}>
                <option value="RESPONSABLE_INSCRIPTO">Responsable inscripto</option>
                <option value="MONOTRIBUTO">Monotributo</option>
                <option value="EXENTO">Exento</option>
              </Select>
            </Campo>
            <Campo etiqueta="Dirección" nombre="direccion">
              <Input name="direccion" defaultValue={c?.direccion ?? ""} />
            </Campo>
            <Campo etiqueta="Teléfono" nombre="telefono">
              <Input name="telefono" defaultValue={c?.telefono ?? ""} />
            </Campo>
          </div>
        </Tarjeta>
        <Tarjeta titulo="Reglas de venta">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Descuento máximo para vendedores (%)" nombre="limiteDescuentoVendedor" ayuda="Por encima de este valor se necesita un encargado o administrador.">
              <Input name="limiteDescuentoVendedor" defaultValue={c?.limiteDescuentoVendedor.toString() ?? "10"} inputMode="decimal" />
            </Campo>
            <Campo etiqueta="Redondeo del total en efectivo ($)" nombre="redondeoEfectivo" ayuda="Múltiplo al que se redondea (ej. 10). Dejá 0 para no redondear.">
              <Input name="redondeoEfectivo" defaultValue={c?.redondeoEfectivo.toString() ?? "0"} inputMode="decimal" />
            </Campo>
            <Campo etiqueta="Los presupuestos valen (días)" nombre="diasVencimientoPresupuesto">
              <Input name="diasVencimientoPresupuesto" type="number" min={1} max={365} defaultValue={c?.diasVencimientoPresupuesto ?? 7} />
            </Campo>
            <div className="sm:col-span-2">
              <Casilla nombre="permitirDescuentos" etiqueta="Permitir descuentos en las ventas" defaultChecked={c?.permitirDescuentos ?? false} ayuda="Si está desactivado, en la pantalla de venta no aparece ningún campo de descuento." />
            </div>
            <div className="sm:col-span-2">
              <Casilla nombre="permitirStockNegativo" etiqueta="Permitir vender sin stock" defaultChecked={c?.permitirStockNegativo ?? true} ayuda="Si está activo, se vende igual con un aviso. Si no, el sistema bloquea la venta." />
            </div>
          </div>
        </Tarjeta>
        <div><BotonEnviar>Guardar</BotonEnviar></div>
      </Formulario>
    </>
  );
}
