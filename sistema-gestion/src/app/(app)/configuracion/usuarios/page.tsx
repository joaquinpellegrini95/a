import { db } from "@/lib/db";
import { requerirUsuario } from "@/lib/sesion";
import { ETIQUETA_ROL } from "@/lib/permisos";
import { formatoFechaHora } from "@/lib/fecha";
import { BotonEnviar, Campo, Casilla, EncabezadoPagina, Formulario, Input, Insignia, Select, Tarjeta } from "@/components/ui";
import { crearUsuario, editarUsuario, restablecerPassword } from "./actions";

export const metadata = { title: "Usuarios y roles" };

const OPCIONES_ROL = (
  <>
    <option value="VENDEDOR">Vendedor</option>
    <option value="ENCARGADO">Encargado</option>
    <option value="ADMINISTRADOR">Administrador</option>
  </>
);

export default async function PaginaUsuarios() {
  const yo = await requerirUsuario();
  const usuarios = await db.usuario.findMany({ orderBy: [{ activo: "desc" }, { nombre: "asc" }] });
  return (
    <>
      <EncabezadoPagina titulo="Usuarios y roles" descripcion="Cada persona entra con su propio usuario. Los usuarios no se borran: se desactivan y conservan su historial." />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-3">
          {usuarios.map((u) => (
            <Tarjeta key={u.id}>
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-semibold">{u.nombre}</span>{" "}
                    <span className="text-sm text-slate-500">@{u.usuario}{u.id === yo.id ? " (vos)" : ""}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Insignia tono={u.rol === "ADMINISTRADOR" ? "azul" : u.rol === "ENCARGADO" ? "amarillo" : "gris"}>{ETIQUETA_ROL[u.rol]}</Insignia>
                    {!u.activo && <Insignia tono="rojo">Desactivado</Insignia>}
                    <span className="hidden text-xs text-slate-500 sm:inline">Último acceso: {formatoFechaHora(u.ultimoAcceso)}</span>
                  </span>
                </summary>
                <div className="mt-4 grid gap-6 border-t border-slate-100 pt-4 lg:grid-cols-2">
                  <Formulario accion={editarUsuario} className="space-y-3">
                    <input type="hidden" name="id" value={u.id} />
                    <Campo etiqueta="Nombre" nombre="nombre"><Input name="nombre" defaultValue={u.nombre} required /></Campo>
                    <Campo etiqueta="Email (opcional)" nombre="email"><Input name="email" type="email" defaultValue={u.email ?? ""} /></Campo>
                    <Campo etiqueta="Rol" nombre="rol"><Select name="rol" defaultValue={u.rol}>{OPCIONES_ROL}</Select></Campo>
                    <Casilla nombre="activo" etiqueta="Usuario activo" defaultChecked={u.activo} />
                    <BotonEnviar>Guardar cambios</BotonEnviar>
                  </Formulario>
                  <Formulario accion={restablecerPassword} alExito="reiniciar" className="space-y-3">
                    <input type="hidden" name="id" value={u.id} />
                    <Campo etiqueta="Nueva contraseña" nombre="password" ayuda="Mínimo 8 caracteres. Avisale a la persona para que la cambie."><Input name="password" type="password" autoComplete="new-password" minLength={8} required /></Campo>
                    <BotonEnviar variante="secundario">Restablecer contraseña</BotonEnviar>
                  </Formulario>
                </div>
              </details>
            </Tarjeta>
          ))}
        </div>
        <Tarjeta titulo="Nuevo usuario" className="h-fit">
          <Formulario accion={crearUsuario} alExito="reiniciar" className="space-y-3">
            <Campo etiqueta="Nombre y apellido" nombre="nombre"><Input name="nombre" required /></Campo>
            <Campo etiqueta="Usuario" nombre="usuario" ayuda="Minúsculas, sin espacios. Ej: maria"><Input name="usuario" autoCapitalize="none" required /></Campo>
            <Campo etiqueta="Email (opcional)" nombre="email"><Input name="email" type="email" /></Campo>
            <Campo etiqueta="Rol" nombre="rol"><Select name="rol" defaultValue="VENDEDOR">{OPCIONES_ROL}</Select></Campo>
            <Campo etiqueta="Contraseña inicial" nombre="password" ayuda="Mínimo 8 caracteres."><Input name="password" type="password" autoComplete="new-password" minLength={8} required /></Campo>
            <BotonEnviar>Crear usuario</BotonEnviar>
          </Formulario>
        </Tarjeta>
      </div>
    </>
  );
}
