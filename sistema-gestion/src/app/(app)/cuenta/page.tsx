import { requerirUsuario } from "@/lib/sesion";
import { ETIQUETA_ROL } from "@/lib/permisos";
import { cambiarMiPassword } from "../configuracion/usuarios/actions";
import { BotonEnviar, Campo, EncabezadoPagina, Formulario, Input, Tarjeta } from "@/components/ui";

export const metadata = { title: "Mi cuenta" };

export default async function MiCuenta() {
  const u = await requerirUsuario();
  return (
    <>
      <EncabezadoPagina titulo="Mi cuenta" descripcion={`${u.nombre} · usuario ${u.usuario} · ${ETIQUETA_ROL[u.rol]}`} />
      <Tarjeta titulo="Cambiar contraseña" className="max-w-md">
        <Formulario accion={cambiarMiPassword} alExito="reiniciar" className="space-y-4">
          <Campo etiqueta="Contraseña actual" nombre="actual">
            <Input name="actual" type="password" autoComplete="current-password" required />
          </Campo>
          <Campo etiqueta="Contraseña nueva" nombre="nueva" ayuda="Mínimo 8 caracteres.">
            <Input name="nueva" type="password" autoComplete="new-password" required minLength={8} />
          </Campo>
          <Campo etiqueta="Repetir contraseña nueva" nombre="repetir">
            <Input name="repetir" type="password" autoComplete="new-password" required />
          </Campo>
          <BotonEnviar>Guardar contraseña</BotonEnviar>
        </Formulario>
      </Tarjeta>
    </>
  );
}
