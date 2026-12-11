// Aplica las migraciones de la base de datos durante la publicación (build).
// - Solo en producción: las versiones de prueba (preview) no tocan la base real.
// - Reintenta si otra publicación está migrando al mismo tiempo (Prisma usa un candado y avisa con un error de espera).
import { spawnSync } from "node:child_process";

const entorno = process.env.VERCEL_ENV; // "production" | "preview" | "development" | undefined (local)
if (entorno === "preview") {
  console.log("[migrar] Publicación de prueba (preview): no se tocan las migraciones de la base.");
  process.exit(0);
}

const INTENTOS = 4;
for (let i = 1; i <= INTENTOS; i++) {
  const r = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", shell: process.platform === "win32" });
  if (r.status === 0) process.exit(0);
  if (i < INTENTOS) {
    const espera = 8 * i;
    console.log(`[migrar] Falló el intento ${i} de ${INTENTOS}. Reintento en ${espera} s…`);
    await new Promise((ok) => setTimeout(ok, espera * 1000));
  }
}
console.error("[migrar] No se pudieron aplicar las migraciones.");
process.exit(1);
