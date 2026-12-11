# Sistema de gestión para comercio minorista

Aplicación web para manejar ventas, caja, stock, compras, clientes con cuenta corriente y reportes de un comercio en Argentina (pesos, español rioplatense, hora de Buenos Aires). Se construye por etapas a partir de la *Especificación del sistema de gestión*.

| Etapa | Contenido | Estado |
|---|---|---|
| 1. Base | Login, usuarios y roles, configuración, productos, listas de precios, importación/exportación Excel | ✅ Lista |
| 2. Vender | Caja, nueva venta, ticket, historial, anulaciones, devoluciones, presupuestos, proveedores | ✅ Lista |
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

## Qué incluye la Etapa 2

- **Caja**: cada persona abre la suya con un monto inicial (solo una abierta por usuario, garantizado en la base). Ingresos y egresos manuales con categoría, y cierre con arqueo: el sistema calcula lo esperado por medio de pago, se carga el efectivo contado y queda registrada (y auditada) la diferencia. Reporte imprimible.
- **Nueva venta** (`/ventas/nueva`): búsqueda por nombre/código, `F2` buscar, `Enter` agregar, `+`/`−` cantidad, `F8` cobrar, `Esc` cancelar. Pago en efectivo (con vuelto), transferencia, tarjeta (posnet) o Mercado Pago, o dividido entre varios. Los precios los resuelve el servidor desde la base (nunca confía en lo que manda la pantalla).
- **Stock** descontado en la misma transacción que la venta; numeración interna correlativa sin saltos; ventas simultáneas probadas.
- **Ticket 80 mm y A4** con la leyenda «Documento no válido como factura».
- **Historial de ventas** con filtros (fecha, vendedor, medio, producto, estado). El vendedor solo ve las suyas.
- **Anulaciones y devoluciones parciales** (encargado/administrador): nada se borra; reintegran stock y dinero desde la caja de quien las hace.
- **Presupuestos**: no tocan stock ni caja; vencen a los N días; se convierten en venta conservando los precios del presupuesto.
- **Comisión por medio de pago** (Configuración → Medios de pago): lo que cobra el posnet / Mercado Pago. Se guarda en cada pago al vender, para que la ganancia (Etapa 4) sea *venta − costo − comisión* aunque después cambie el porcentaje.
- **Descuentos**: desactivados por defecto (Configuración → Datos del negocio). Si se activan, el vendedor tiene un tope y necesita la clave de un encargado para pasarlo.
- **Productos**: el precio de venta se carga a mano y el porcentaje de ganancia sobre el costo se calcula (o al revés) producto por producto; categorías y marcas se crean desde el mismo formulario; «Guardar y cargar otro».
- **Proveedores**: alta, edición y baja (la cuenta corriente y las compras llegan en la Etapa 3).

Hay un tutorial para quien lo usa en [`docs/TUTORIAL.md`](docs/TUTORIAL.md).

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
- La **comisión** de cada medio de pago es un porcentaje único por medio. Si el posnet cobra distinto débito y crédito, se pueden crear dos medios («Tarjeta débito» y «Tarjeta crédito») con su comisión.
- Ventas simultáneas y stock: cada venta bloquea la caja y los productos que toca; si dos personas venden el último producto al mismo tiempo, la segunda ve un aviso (o queda bloqueada si se desactivó la venta sin stock).
- La **foto** del producto es una URL (el hosting de Vercel no guarda archivos).
- Importar ~500 productos tarda unos 8 segundos contra una base local; contra una base remota puede tardar más. Para archivos mucho más grandes conviene dividirlos.
