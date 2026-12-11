"use server";

import { revalidatePath } from "next/cache";
import { requerirPermiso } from "@/lib/sesion";
import { protegido, texto, type EstadoForm } from "@/lib/acciones";
import { borrarDatosDePrueba, confirmarPuestaEnMarcha } from "@/lib/reinicio";

export async function borrarDatosAccion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("gestionarUsuariosYConfiguracion");
    await borrarDatosDePrueba({ usuarioId: u.id, password: String(fd.get("password") ?? ""), frase: texto(fd, "frase") });
    revalidatePath("/", "layout");
    return { ok: true, mensaje: "Listo: se borraron los datos de prueba. El sistema quedó vacío para empezar." };
  });
}

export async function confirmarPuestaEnMarchaAccion(_prev: EstadoForm, fd: FormData): Promise<EstadoForm> {
  return protegido(async () => {
    const u = await requerirPermiso("gestionarUsuariosYConfiguracion");
    await confirmarPuestaEnMarcha({ usuarioId: u.id, password: String(fd.get("password") ?? "") });
    revalidatePath("/configuracion/empezar");
    return { ok: true, mensaje: "Confirmado. ¡A trabajar!" };
  });
}
