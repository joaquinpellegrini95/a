import { BotonEnviar, Campo, Casilla, Formulario, Input, Select, Textarea } from "@/components/ui";
import { guardarCliente } from "./actions";

export interface DatosCliente {
  id?: number;
  nombre: string;
  tipoDocumento: string;
  documento: string;
  condicionIva: string;
  telefono: string;
  email: string;
  direccion: string;
  limiteCredito: string;
  notas: string;
  activo: boolean;
}

export function FormularioCliente({ cliente, puedeLimite }: { cliente?: DatosCliente; puedeLimite: boolean }) {
  return (
    <Formulario accion={guardarCliente} className="grid max-w-3xl gap-4 sm:grid-cols-2">
      {cliente?.id && <input type="hidden" name="id" value={cliente.id} />}
      <Campo etiqueta="Nombre o razón social" nombre="nombre" className="sm:col-span-2"><Input name="nombre" defaultValue={cliente?.nombre} required autoFocus={!cliente} /></Campo>
      <Campo etiqueta="Tipo de documento" nombre="tipoDocumento">
        <Select name="tipoDocumento" defaultValue={cliente?.tipoDocumento ?? ""}><option value="">Sin dato</option><option value="DNI">DNI</option><option value="CUIT">CUIT</option><option value="CUIL">CUIL</option></Select>
      </Campo>
      <Campo etiqueta="Número de documento" nombre="documento"><Input name="documento" defaultValue={cliente?.documento} inputMode="numeric" /></Campo>
      <Campo etiqueta="Condición frente al IVA" nombre="condicionIva">
        <Select name="condicionIva" defaultValue={cliente?.condicionIva ?? "CONSUMIDOR_FINAL"}>
          <option value="CONSUMIDOR_FINAL">Consumidor final</option>
          <option value="MONOTRIBUTO">Monotributo</option>
          <option value="RESPONSABLE_INSCRIPTO">Responsable inscripto</option>
          <option value="EXENTO">Exento</option>
        </Select>
      </Campo>
      <Campo etiqueta="Teléfono" nombre="telefono"><Input name="telefono" defaultValue={cliente?.telefono} /></Campo>
      <Campo etiqueta="Email" nombre="email"><Input name="email" type="email" defaultValue={cliente?.email} /></Campo>
      <Campo etiqueta="Dirección" nombre="direccion"><Input name="direccion" defaultValue={cliente?.direccion} /></Campo>
      {puedeLimite ? (
        <Campo etiqueta="Límite de crédito ($)" nombre="limiteCredito" ayuda="Lo máximo que puede deber. Vacío = sin límite. 0 = no puede comprar a cuenta.">
          <Input name="limiteCredito" defaultValue={cliente?.limiteCredito} inputMode="decimal" placeholder="Sin límite" />
        </Campo>
      ) : (
        <p className="self-end text-sm text-slate-500">Un encargado define el límite de crédito. Hasta entonces no puede comprar a cuenta.</p>
      )}
      <Campo etiqueta="Notas" nombre="notas" className="sm:col-span-2"><Textarea name="notas" rows={3} defaultValue={cliente?.notas} /></Campo>
      {cliente?.id && <div className="sm:col-span-2"><Casilla nombre="activo" etiqueta="Activo" defaultChecked={cliente.activo} ayuda="Si lo desactivás no aparece al vender, pero se conserva su cuenta corriente." /></div>}
      <div className="sm:col-span-2"><BotonEnviar>{cliente?.id ? "Guardar cambios" : "Crear cliente"}</BotonEnviar></div>
    </Formulario>
  );
}
