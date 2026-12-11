import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

export default function setup() {
  const env = readFileSync(new URL("../.env.test", import.meta.url), "utf8");
  const url = env.match(/DATABASE_URL="?([^"\n]+)"?/)?.[1];
  if (!url) throw new Error("Falta DATABASE_URL en .env.test");
  // Deja la base de pruebas con el esquema al día.
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
}
