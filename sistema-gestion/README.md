# Sistema de gestión para comercio minorista

Aplicación web para manejar ventas, caja, stock, compras, clientes con cuenta corriente y reportes de un comercio en Argentina (pesos, español rioplatense, hora de Buenos Aires). Se construye por etapas a partir de la *Especificación del sistema de gestión*.

| Etapa | Contenido | Estado |
|---|---|---|
| 1. Base | Login, usuarios y roles, configuración, productos, listas de precios, importación/exportación Excel | ✅ Lista |
| 2. Vender | Caja, nueva venta, ticket, historial, anulaciones, devoluciones, presupuestos, proveedores | ✅ Lista |
| 3. Clientes y compras | Cuenta corriente, proveedores, compras, ajustes de stock, actualización masiva de precios | ✅ Lista |
| 4. Reportes | Tablero, reportes, exportación, gastos | ✅ Lista |
| 5. Publicar | Copias de seguridad, guía de uso y de publicación, módulo de comprobantes listo para ARCA | ✅ Lista (la factura electrónica ARCA queda como opcional futuro) |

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

## Qué incluye la Etapa 3

- **Clientes** con condición de IVA, documento, teléfono y **límite de crédito** (vacío = sin límite, 0 = no se le puede vender a cuenta).
- **Cuenta corriente de clientes**: medio de pago «Cuenta corriente» (solo con cliente elegido, combinable con otros medios). El límite se verifica **con la fila del cliente bloqueada**, así que ventas simultáneas no pueden pasarse del límite (test con 6 ventas a la vez). Si se supera, pide autorización de un encargado. Anular o devolver una venta a cuenta baja la deuda en vez de mover la caja. El saldo siempre es la suma de los movimientos (test).
- **Cobros** (`Clientes → cliente → Registrar un pago`): entran a la caja abierta de quien cobra; se anulan con el movimiento inverso. **Deudores** con antigüedad de la deuda. **Resumen de cuenta** imprimible.
- **Compras** a proveedores: suman stock, pueden actualizar el costo (y recalcular precios por margen) y generan deuda; pago inmediato opcional; anulación bloqueada si el stock ya no alcanza. **Cuenta corriente de proveedores** con pagos (el efectivo sale de la caja abierta).
- **Ajustes de stock** (sumar / restar / dejar en) con motivo obligatorio, **actualización masiva de precios** con vista previa y filtros.

## Qué incluye la Etapa 4

- **Tablero de inicio**: ventas de hoy y del mes (comparadas con el mismo tramo del mes anterior), ticket promedio, ganancia del mes, deudores y stock bajo.
- **Reportes** (`/reportes`, con filtro de fechas, impresión, **Excel y CSV**): ventas por día / vendedor / medio de pago / categoría, productos más y menos vendidos, ganancia por día y por producto, valor del stock a costo y a precio, productos bajo el mínimo, saldos de clientes y proveedores, movimientos de caja y gastos.
- **Ganancia** = ventas netas − **costo guardado en cada venta** − **comisión guardada en cada pago**; luego se restan los **gastos**. Las ventas anuladas no cuentan y las devoluciones se descuentan de la venta original (`src/lib/reportes.ts`, con tests que cruzan los totales contra ventas y caja).
- **Gastos** (alquiler, servicios, sueldos, impuestos, otros): opcionalmente salen de la caja en efectivo; no se borran, se anulan.
- **Vendedor**: solo ve «Mis ventas de hoy», sin costos ni ganancias (se valida también en el servidor y en las descargas).
- Los reportes son datos (`ResultadoReporte`) y una sola pantalla/exportación los muestra: agregar un reporte nuevo es agregar una entrada en `REPORTES`.

## Qué incluye la Etapa 5

- **Copias de seguridad**: `scripts/backup.sh` y `scripts/restore.sh` (ver abajo); en la app, **Configuración → Copias de seguridad** con la descarga de todos los datos en Excel (solo administrador, queda auditada).
- **Comprobantes** aislados en `src/lib/comprobantes.ts`: hoy es el *emisor manual* (se carga tipo, punto de venta y número de la factura emitida por fuera, al vender o después, una sola vez). Para emitir desde el sistema se escribe otro emisor (ARCA WSAA + WSFEv1, o un proveedor con API) sin tocar las ventas; el certificado va como secreto del servidor, nunca en el repositorio.
- **Empezar de cero** (`Configuración → Empezar a usarlo`, solo administrador): borra los datos de prueba (productos, clientes, ventas, cajas…) conservando usuarios, negocio, medios de pago y listas; pide la contraseña y una frase de confirmación. Al confirmar la *puesta en marcha* el borrado queda bloqueado para siempre.
- **Chequeo de salud** `GET /api/salud` (200 si la app y la base responden) para un monitor externo.
- **Guía de uso**: [`docs/TUTORIAL.md`](docs/TUTORIAL.md).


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

Los tests **nunca** tocan la base de desarrollo: usan `.env.test`. Cubren las 13 reglas de negocio, permisos, formato de montos y redondeo, interpretación de números argentinos, importación/exportación, precios por margen, movimientos de stock (incluida la concurrencia: 30 ventas simultáneas del mismo producto no pierden stock) y atomicidad de la importación.

## Importar productos

Hay una **planilla lista para completar** (`public/Planilla-para-cargar-productos.xlsx`, también en `paquete-para-la-duena/`): trae listas desplegables para unidad e IVA, instrucciones y un ejemplo. Máximo 500 productos por archivo. Los números de Excel se leen como números reales (1,125 kg es 1,125 y no 1125).

`Productos → Importar`. Solo el **nombre** es obligatorio. Columnas reconocidas (con variantes de nombre como «Descripción», «EAN», «Rubro», «Precio de costo»): `codigo, nombre, codigos_barras, categoria, marca, proveedor, unidad, iva, costo, precio, stock, stock_minimo` y `precio <nombre de otra lista>` (ej. `precio Mayorista`).

- Si el **código ya existe**, el producto se actualiza; si no, se crea (sin código, se asigna uno automático).
- Número a la argentina (`1.234,56`) o a la inglesa (`1234.56`). Un punto seguido de 3 dígitos se toma como miles (`1.500` = 1500).
- Categorías, marcas y proveedores que no existan se crean.
- Si no hay columna `precio`, se calcula con el margen de cada lista. Si la hay, queda como precio manual.
- El stock del archivo se usa en productos **nuevos**. Para pisar el stock de los existentes hay que tildar «Reemplazar el stock»: se registra un ajuste por la diferencia.
- Las filas con error se informan y se omiten; las demás se guardan juntas en una sola transacción.
- Acepta `.xlsx` y `.csv` (UTF-8 o el CSV «normal» de Excel en español). Hay una planilla de ejemplo para descargar.

## Backup y restauración

**Tres capas, de la más fácil a la más completa:**

1. **Excel con todos los datos** (para la dueña): *Configuración → Copias de seguridad → Descargar mis datos*. Legible, pero **no sirve para restaurar** el sistema.
2. **Historial de la base (Neon)**: Neon guarda los cambios y permite volver a un momento anterior (*proyecto → Backup & Restore → Restore*). La ventana depende del plan (en el gratuito son pocas horas; en los pagos, días). Es lo más práctico ante un error reciente. Conviene contratar un plan con más historial cuando el negocio ya dependa del sistema.
3. **Copia completa con las herramientas de PostgreSQL** (para quien administra):

```bash
scripts/backup.sh                       # guarda backups/gestion-AAAA-MM-DD_HHMM.dump (conserva las últimas 30)
scripts/restore.sh backups/gestion-2026-12-11_1644.dump   # pide escribir el nombre de la base para confirmar
```

Ambos leen `DATABASE_URL` del entorno o de `.env` (con la cadena **directa** de Neon). Hace falta `pg_dump`/`pg_restore` (cliente de PostgreSQL) de la misma versión que la base o más nueva. **Probado**: copia de una base con datos y restauración sobre otra vacía, con las mismas cantidades de ventas, productos, clientes y movimientos.

**Backup diario automático:** se programa `scripts/backup.sh` en una computadora que quede prendida (cron en Linux/Mac, Programador de tareas en Windows) y se copia la carpeta `backups/` a un disco externo o a un servicio de nube **privado**. No subas las copias a un repositorio público ni a artefactos de GitHub: contienen datos de clientes. Una **prueba de restauración** cada tanto (restaurar en una base vacía de prueba) es lo único que confirma que la copia sirve.

**Para restaurar en producción:** primero pará de usar el sistema, restaurá con Neon (opción 2) o con `restore.sh` apuntando a la base de producción, y volvé a publicar si hace falta.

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
6. **Dominio propio** (opcional): en Vercel → *Settings → Domains* se agrega el dominio y se siguen las instrucciones de DNS; el sistema ya queda con HTTPS.
7. **Aviso si se cae** (opcional): un monitor gratuito (por ejemplo UptimeRobot) que consulte `https://tu-dominio/api/salud` cada 5 minutos y avise por mail si no responde 200.
8. Desde ese momento se puede usar a la vez desde varias computadoras y celulares: cada persona entra con su usuario y tiene su propia caja.

## Decisiones y supuestos a confirmar

- **IVA**: precios de venta **y costos** se cargan con IVA incluido. La alícuota de cada producto queda guardada para discriminar IVA más adelante.
- Los **montos** son `Decimal(14,2)` y las **cantidades** `Decimal(14,3)` (para kg, metros y litros). Nunca hay números de punto flotante.
- **Stock bajo** = stock actual *menor* que el mínimo.
- La **comisión** de cada medio de pago es un porcentaje único por medio. Si el posnet cobra distinto débito y crédito, se pueden crear dos medios («Tarjeta débito» y «Tarjeta crédito») con su comisión.
- Ventas simultáneas y stock: cada venta bloquea la caja y los productos que toca; si dos personas venden el último producto al mismo tiempo, la segunda ve un aviso (o queda bloqueada si se desactivó la venta sin stock).
- La **foto** del producto es una URL (el hosting de Vercel no guarda archivos).
- Importar ~500 productos tarda unos 8 segundos contra una base local; contra una base remota puede tardar más. Para archivos mucho más grandes conviene dividirlos.
