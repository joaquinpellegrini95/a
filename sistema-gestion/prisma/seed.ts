import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { sembrarBase } from "../src/lib/seed-base";
import { precioPorMargen } from "../src/lib/dinero";

const db = new PrismaClient();

const esProduccion = process.env.NODE_ENV === "production";

async function usuario(nombre: string, usuario: string, rol: "ADMINISTRADOR" | "ENCARGADO" | "VENDEDOR", password: string) {
  return db.usuario.upsert({
    where: { usuario },
    create: { nombre, usuario, rol, passwordHash: await bcrypt.hash(password, 10) },
    update: {},
  });
}

const CATEGORIAS = ["Almacén", "Bebidas", "Limpieza", "Perfumería", "Golosinas", "Lácteos"];
const MARCAS = ["Marca A", "Marca B", "Marca C", "Marca D"];
const BASE = [
  ["Yerba mate 1 kg", 0], ["Azúcar 1 kg", 0], ["Harina 000 1 kg", 0], ["Fideos tallarín 500 g", 0], ["Aceite girasol 900 ml", 0],
  ["Arroz largo fino 1 kg", 0], ["Galletitas dulces", 0], ["Café molido 250 g", 0], ["Gaseosa cola 2,25 L", 1], ["Agua mineral 2 L", 1],
  ["Cerveza lata 473 ml", 1], ["Jugo en polvo", 1], ["Vino tinto 750 ml", 1], ["Lavandina 1 L", 2], ["Detergente 750 ml", 2],
  ["Jabón en polvo 800 g", 2], ["Suavizante 900 ml", 2], ["Limpiapisos 900 ml", 2], ["Shampoo 400 ml", 3], ["Jabón de tocador x3", 3],
  ["Pasta dental 90 g", 3], ["Desodorante aerosol", 3], ["Papel higiénico x4", 3], ["Alfajor triple", 4], ["Chocolate 100 g", 4],
  ["Caramelos 150 g", 4], ["Chicles x10", 4], ["Leche entera 1 L", 5], ["Yogur bebible 1 L", 5], ["Queso cremoso kg", 5], ["Manteca 200 g", 5],
] as const;

async function main() {
  await sembrarBase(db);

  const adminPass = process.env.ADMIN_PASSWORD ?? (esProduccion ? "" : "admin1234");
  if (!adminPass) throw new Error("En producción definí ADMIN_PASSWORD para crear el administrador inicial.");
  const admin = await usuario("Administrador", process.env.ADMIN_USUARIO ?? "admin", "ADMINISTRADOR", adminPass);
  console.log(`✔ Administrador: ${admin.usuario}${process.env.ADMIN_PASSWORD ? "" : " / " + adminPass}`);

  if (process.env.SEED_DEMO !== "1" && esProduccion) return;

  await usuario("Encargada Demo", "encargado", "ENCARGADO", "encargado1234");
  await usuario("Vendedor Demo", "vendedor", "VENDEDOR", "vendedor1234");
  console.log("✔ Usuarios de prueba: encargado / encargado1234 · vendedor / vendedor1234");

  if ((await db.producto.count()) > 0) return console.log("• Ya hay productos: no se cargan los de prueba.");

  const cats = await Promise.all(CATEGORIAS.map((nombre) => db.categoria.upsert({ where: { nombre }, create: { nombre }, update: {} })));
  const marcas = await Promise.all(MARCAS.map((nombre) => db.marca.upsert({ where: { nombre }, create: { nombre }, update: {} })));
  const proveedor = await db.proveedor.upsert({ where: { razonSocial: "Distribuidora Demo S.A." }, create: { razonSocial: "Distribuidora Demo S.A." }, update: {} });
  const listas = await db.listaPrecio.findMany({ where: { activo: true } });

  let n = 0;
  for (const [nombre, c] of BASE) {
    n++;
    const costo = 300 + ((n * 977) % 4200); // costos pseudo-aleatorios pero repetibles
    const stock = (n * 7) % 40;
    const p = await db.producto.create({
      data: {
        codigo: String(n).padStart(5, "0"),
        nombre,
        categoriaId: cats[c].id,
        marcaId: marcas[n % marcas.length].id,
        proveedorId: proveedor.id,
        costo,
        stockMinimo: 5,
        alicuotaIva: n % 9 === 0 ? 10.5 : 21,
        codigosBarra: { create: [{ codigo: `779${String(n).padStart(10, "0")}` }] },
        precios: { create: listas.map((l) => ({ listaId: l.id, precio: precioPorMargen(costo, l.tipo === "MARGEN" ? l.margen : 40), fijo: l.tipo === "FIJO" })) },
      },
    });
    if (stock > 0) {
      await db.producto.update({ where: { id: p.id }, data: { stockActual: stock } });
      await db.movimientoStock.create({ data: { productoId: p.id, tipo: "INICIAL", cantidad: stock, saldo: stock, motivo: "Stock inicial (datos de prueba)", usuarioId: admin.id } });
    }
  }
  console.log(`✔ ${n} productos de prueba cargados.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
