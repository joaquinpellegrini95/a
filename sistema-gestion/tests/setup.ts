import { readFileSync } from "node:fs";
import path from "node:path";

// Los tests usan SIEMPRE la base de pruebas, nunca la de desarrollo.
const env = readFileSync(path.resolve(__dirname, "../.env.test"), "utf8");
process.env.DATABASE_URL = env.match(/DATABASE_URL="?([^"\n]+)"?/)![1];
