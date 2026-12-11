# Sistema de gestión para comercio minorista

Aplicación web para manejar ventas, caja, stock, compras, clientes con cuenta corriente y reportes de un comercio en Argentina (pesos, español rioplatense, hora de Buenos Aires). Se construye por etapas a partir de la *Especificación del sistema de gestión*.

| Etapa | Contenido | Estado |
|---|---|---|
| 1. Base | Login, usuarios y roles, configuración, productos, listas de precios, importación/exportación Excel | ✅ Lista |
| 2. Vender | Caja, nueva venta, ticket, historial, anulaciones, presupuestos | Pendiente |
| 3. Clientes y compras | Cuenta corriente, proveedores, compras, ajustes de stock, actualización masiva de precios | Pendiente |
| 4. Reportes | Tablero, reportes, exportación, gastos | Pendiente |
| 5. Publicar | Hosting, backups automáticos, guía de uso, (opcional) factura electrónica ARCA | Pendiente |

**Stack:** Next.js 15 (App Router) · TypeScript · PostgreSQL · Prisma 6 · Auth.js (usuario y contraseña) · Tailwind CSS 4.

## Qué incluye la Etapa 1

- **Login** con usuario y contraseña (bcrypt). La sesión se cierra sola a las 12 horas. Si un administrador desactiva a alguien o le cambia el rol, rige en el siguiente clic.
- **Roles** Administrador / Encargado / Vendedor con la matriz de permisos de la especificación (`src/lib/permisos.ts`, con test).
- **Usuarios**: alta, cambio de rol, desactivación (nunca se borran), restablecer contraseña; cada persona puede cambiar la suya. Siempre queda al menos un administrador activo.
- **Configuración**: datos del negocio, límite de descuento de vendedores, venta sin stock sí/no, redondeo del efectivo, medios de pago con recargo, listas de precios.
- **Productos**: código interno, varios códigos de barras, categoría, marca, proveedor, unidad, IVA, costo, stock mínimo, foto (URL), baja lógica, búsqueda por nombre/código/barras, filtros, alerta de stock bajo, historial de movimientos de stock con saldo.
- **Listas de precios**: «Lista general» y «Mayorista» (editables). Cada lista es por *margen sobre el costo* o *precio fijo*. El precio automático sigue al costo; el cargado a mano no.
- **Importar / exportar Excel y CSV** con vista previa, errores por fila y todo-o-nada al confirmar.
- **Auditoría**: cambios de precio y costo, ajustes de stock, usuarios, configuración (quién, cuándo, valor anterior y nuevo).

## Instalar y correr

Requisitos: Node.js 20+ y PostgreSQL 14+.

```bash
cd sistema-gestion
npm install
cp .env.example .env            # y completá DATABASE_URL y AUTH_SECRET (openssl rand -base64 32)
npx prisma migrate deploy       # crea las tablas
npm run db:seed                 # datos de referencia + usuarios y productos de prueba
npm run dev                     # http://localhost:3000
```

Usuarios de prueba (solo en desarrollo): `admin / admin1234`, `encargado / encargado1234`, `vendedor / vendedor1234`.

Comandos útiles: `npm test` (tests), `npm run typecheck`, `npm run build`, `npm run db:migrate` (nueva migración al cambiar `prisma/schema.prisma`).

## Tests

```bash
createdb gestion_test           # una vez; usa la base indicada en .env.test
npm test
```

Los tests **nunca** tocan la base de desarrollo: usan `.env.test`. Cubren permisos, formato de montos y redondeo, interpretación de números argentinos, importación/exportación, precios por margen, movimientos de stock (incluida la concurrencia: 30 ventas simultáneas del mismo producto no pierden stock) y atomicidad de la importación.

## Importar productos

`Productos → Importar`. Solo el **nombre** es obligatorio. Columnas reconocidas (con variantes de nombre como «Descripción», «EAN», «Rubro», «Precio de costo»): `codigo, nombre, codigos_barras, categoria, marca, proveedor, unidad, iva, costo, precio, stock, stock_minimo` y `precio <nombre de otra lista>` (ej. `precio Mayorista`).

- Si el **código ya existe**, el producto se actualiza; si no, se crea (sin código, se asigna uno automático).
- Número a la argentina (`1.234,56`) o a la inglesa (`1234.56`). Un punto seguido de 3 dígitos se toma como miles (`1.500` = 1500).
- Categorías, marcas y proveedores que no existan se crean.
- Si no hay columna `precio`, se calcula con el margen de cada lista. Si la hay, queda como precio manual.
- El stock del archivo se usa en productos **nuevos**. Para pisar el stock de los existentes hay que tildar «Reemplazar el stock»: se registra un ajuste por la diferencia.
- Las filas con error se informan y se omiten; las demás se guardan juntas en una sola transacción.
- Acepta `.xlsx` y `.csv` (UTF-8 o el CSV «normal» de Excel en español). Hay una planilla de ejemplo para descargar.

## Backup

```bash
pg_dump --format=custom --file=backup-$(date +%F).dump "$DATABASE_URL"
pg_restore --clean --if-exists --dbname="$DATABASE_URL" backup-AAAA-MM-DD.dump
```

En Neon o Supabase hay backups automáticos del lado del servicio (la configuración de backups diarios se completa en la Etapa 5).

## Publicar en internet (sin terminal)

1. **Base de datos** (Neon, gratis para empezar): crear un proyecto y copiar la *connection string* **directa** (sin "pooled").
2. **App** (Vercel): importar el repositorio con **Root Directory** = `sistema-gestion` y cargar estas variables:
   - `DATABASE_URL`: la cadena de Neon.
   - `AUTH_SECRET`: un texto largo y aleatorio (`openssl rand -base64 32`).
   - `AUTH_TRUST_HOST` = `true`
   - `ADMIN_USUARIO` (opcional, por defecto `admin`) y `ADMIN_PASSWORD` (mínimo 8 caracteres).
3. Si el código está en una rama que no es `main`, en Vercel: *Settings → Git → Production Branch*.
4. Publicar. En cada publicación se crean/actualizan las tablas solas (`prisma migrate deploy` está en el build) y, en el primer arranque con la base vacía, se crea el administrador con esos datos (`src/instrumentation.ts`).
5. Entrar, cambiar la contraseña desde *Mi cuenta* y **borrar `ADMIN_PASSWORD` de Vercel**.

## Decisiones y supuestos a confirmar

- **IVA**: precios de venta **y costos** se cargan con IVA incluido. La alícuota de cada producto queda guardada para discriminar IVA más adelante.
- Los **montos** son `Decimal(14,2)` y las **cantidades** `Decimal(14,3)` (para kg, metros y litros). Nunca hay números de punto flotante.
- **Stock bajo** = stock actual *menor* que el mínimo.
- Los **proveedores** se crean por ahora desde la importación o la base; su ficha completa llega en la Etapa 3.
- La **foto** del producto es una URL (el hosting de Vercel no guarda archivos).
- Importar ~500 productos tarda unos 8 segundos contra una base local; contra una base remota puede tardar más. Para archivos mucho más grandes conviene dividirlos.
