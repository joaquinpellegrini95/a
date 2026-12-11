import { BotonEnviar, Campo, Casilla, Formulario, Input, Select, Textarea } from "@/components/ui";
import { guardarProveedor } from "./actions";

export interface DatosProveedor {
  id?: number;
  razonSocial: string;
  cuit: string;
  condicionIva: string;
  telefono: string;
  email: string;
  direccion: string;
  notas: string;
  activo: boolean;
}

export function FormularioProveedor({ proveedor }: { proveedor?: DatosProveedor }) {
  return (
    <Formulario accion={guardarProveedor} className="grid max-w-3xl gap-4 sm:grid-cols-2">
      {proveedor?.id && <input type="hidden" name="id" value={proveedor.id} />}
      <Campo etiqueta="Nombre o razón social" nombre="razonSocial" className="sm:col-span-2"><Input name="razonSocial" defaultValue={proveedor?.razonSocial} required autoFocus={!proveedor} /></Campo>
      <Campo etiqueta="CUIT (opcional)" nombre="cuit"><Input name="cuit" defaultValue={proveedor?.cuit} inputMode="numeric" placeholder="30-12345678-9" /></Campo>
      <Campo etiqueta="Condición frente al IVA" nombre="condicionIva">
        <Select name="condicionIva" defaultValue={proveedor?.condicionIva ?? "RESPONSABLE_INSCRIPTO"}>
          <option value="RESPONSABLE_INSCRIPTO">Responsable inscripto</option>
          <option value="MONOTRIBUTO">Monotributo</option>
          <option value="EXENTO">Exento</option>
          <option value="CONSUMIDOR_FINAL">Sin datos / consumidor final</option>
        </Select>
      </Campo>
      <Campo etiqueta="Teléfono" nombre="telefono"><Input name="telefono" defaultValue={proveedor?.telefono} /></Campo>
      <Campo etiqueta="Email" nombre="email"><Input name="email" type="email" defaultValue={proveedor?.email} /></Campo>
      <Campo etiqueta="Dirección" nombre="direccion" className="sm:col-span-2"><Input name="direccion" defaultValue={proveedor?.direccion} /></Campo>
      <Campo etiqueta="Notas" nombre="notas" className="sm:col-span-2"><Textarea name="notas" rows={3} defaultValue={proveedor?.notas} placeholder="Días de entrega, condiciones de pago…" /></Campo>
      {proveedor?.id && <div className="sm:col-span-2"><Casilla nombre="activo" etiqueta="Activo" defaultChecked={proveedor.activo} ayuda="Si lo desactivás deja de aparecer al cargar productos, pero se conserva su historial." /></div>}
      <div className="sm:col-span-2"><BotonEnviar>{proveedor?.id ? "Guardar cambios" : "Crear proveedor"}</BotonEnviar></div>
    </Formulario>
  );
}
