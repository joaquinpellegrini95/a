import { beforeEach, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { asegurarAdministradorInicial } from "@/lib/bootstrap";
import { reiniciarBase } from "./helpers";

beforeEach(async () => {
  await reiniciarBase();
  await db.usuario.deleteMany();
  await db.listaPrecio.deleteMany();
});

describe("administrador inicial", () => {
  it("crea datos de referencia y el administrador cuando la base está vacía", async () => {
    expect(await asegurarAdministradorInicial(db, { ADMIN_USUARIO: "Dueña", ADMIN_PASSWORD: "clave-segura-1" })).toBe("creado");
    const u = await db.usuario.findUniqueOrThrow({ where: { usuario: "dueña" } });
    expect(u.rol).toBe("ADMINISTRADOR");
    expect(await bcrypt.compare("clave-segura-1", u.passwordHash)).toBe(true);
    expect(await db.listaPrecio.count({ where: { esGeneral: true } })).toBe(1);
    expect(await db.medioPago.count()).toBeGreaterThan(0);
  });

  it("no hace nada si ya hay usuarios (no pisa ni duplica)", async () => {
    await asegurarAdministradorInicial(db, { ADMIN_PASSWORD: "clave-segura-1" });
    expect(await asegurarAdministradorInicial(db, { ADMIN_PASSWORD: "otra-clave-2" })).toBe("ya_existe");
    expect(await db.usuario.count()).toBe(1);
  });

  it("no crea nada con una contraseña ausente o muy corta", async () => {
    expect(await asegurarAdministradorInicial(db, {})).toBe("sin_configurar");
    expect(await asegurarAdministradorInicial(db, { ADMIN_PASSWORD: "corta" })).toBe("sin_configurar");
    expect(await db.usuario.count()).toBe(0);
  });
});
