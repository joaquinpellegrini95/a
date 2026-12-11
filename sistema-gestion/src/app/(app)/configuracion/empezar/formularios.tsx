"use client";

import { BotonEnviar, Campo, Formulario, Input } from "@/components/ui";
import { FRASE_BORRAR } from "@/lib/reinicio-frase";
import { borrarDatosAccion, confirmarPuestaEnMarchaAccion } from "./actions";

export function FormularioBorrar() {
  return (
    <Formulario accion={borrarDatosAccion} alExito="reiniciar" className="max-w-md space-y-3">
      <Campo etiqueta={`Escribí ${FRASE_BORRAR} para confirmar`} nombre="frase"><Input name="frase" autoComplete="off" /></Campo>
      <Campo etiqueta="Tu contraseña de administrador" nombre="password"><Input name="password" type="password" autoComplete="current-password" /></Campo>
      <BotonEnviar variante="peligro">Borrar todos los datos de prueba</BotonEnviar>
    </Formulario>
  );
}

export function FormularioConfirmar() {
  return (
    <Formulario accion={confirmarPuestaEnMarchaAccion} className="max-w-md space-y-3">
      <Campo etiqueta="Tu contraseña de administrador" nombre="password"><Input name="password" type="password" autoComplete="current-password" /></Campo>
      <BotonEnviar>Ya terminé de probar: empezar a usarlo de verdad</BotonEnviar>
    </Formulario>
  );
}
