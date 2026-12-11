export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { db } = await import("@/lib/db");
  const { asegurarAdministradorInicial } = await import("@/lib/bootstrap");
  try {
    const r = await asegurarAdministradorInicial(db);
    if (r === "creado") console.log("[bootstrap] Administrador inicial creado.");
    if (r === "sin_configurar") console.warn("[bootstrap] No hay usuarios. Definí ADMIN_PASSWORD (mínimo 8 caracteres) para crear el administrador inicial.");
  } catch (e) {
    console.error("[bootstrap] No se pudo verificar el administrador inicial:", e);
  }
}
