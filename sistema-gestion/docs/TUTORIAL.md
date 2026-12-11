# Cómo usar el sistema — guía para el negocio

Esta guía es para quien atiende el local. No hace falta saber nada de computación. Funciona igual en la compu y en el celular (entrá con el navegador, Chrome o Safari, a la dirección que te pasaron).

---

## 1. Entrar

1. Abrí la dirección del sistema.
2. Escribí tu **usuario** y tu **contraseña** y tocá **Ingresar**.
3. Para salir, tocá el ícono de la flechita arriba a la derecha (en el celular: **Más → Cerrar sesión**).

La sesión se cierra sola a las 12 horas. Si te olvidás la contraseña, la dueña (administradora) te puede poner una nueva.

> **Primer día:** entrá, tocá **Mi cuenta** y cambiá la contraseña que te dieron por una tuya.

---

## 2. Antes de empezar a vender: configuración (solo la dueña)

Entrá a **Configuración** (menú de la izquierda; en el celular: **Más → Configuración**).

### Datos del negocio
Nombre, dirección, teléfono y CUIT. Salen impresos en los tickets.

### Medios de pago
Ya vienen cargados: **Efectivo, Transferencia, Tarjeta (Posnet) y Mercado Pago**.
En cada uno podés poner la **Comisión (%)**: lo que te descuenta el posnet o Mercado Pago por cada cobro. **No cambia el precio que paga el cliente**: el sistema la descuenta de tu ganancia para que los números sean reales. Si el posnet cobra distinto el débito que el crédito, creá dos medios («Tarjeta débito» y «Tarjeta crédito»), cada uno con su porcentaje.

Si no le cobrás de más al cliente, dejá **Recargo al cliente** en 0.

### Usuarios (para tus empleadas)
**Configuración → Usuarios → Crear usuario.** Elegí el rol:

| Rol | Qué puede hacer |
|---|---|
| **Vendedor** | Abrir y cerrar *su* caja, vender, hacer presupuestos, imprimir tickets y consultar productos y stock. **No ve costos, ganancias ni proveedores, no cambia precios y no puede anular ventas.** Solo ve sus propias ventas (y en *Mis ventas* solo las de hoy). Puede anotar clientes nuevos y cobrarles lo que deben. |
| **Encargado** | Todo lo del vendedor, más cargar y editar productos y precios, ver costos, comprar a proveedores, ajustar stock, anular ventas, hacer devoluciones, ver reportes y cargar gastos. No toca la configuración ni los usuarios. |
| **Administrador** | Todo. |

Para una empleada que solo vende y mira stock: rol **Vendedor**.
Si una empleada se va, **desactivala** (no se borra, así queda el historial de lo que vendió).

---

## 3. Cargar los productos

Menú **Productos → Nuevo producto**. Completá:

- **Nombre** (obligatorio). Ej.: «Yerba mate 1 kg».
- **Categoría** y **Marca**: elegilas de la lista. Si no existe, elegí **+ Crear nueva…**, escribí el nombre y tocá **Agregar**, sin salir de la pantalla.
- **Se vende por**: unidad, kilo, metro o litro.
- **Stock inicial**: cuántos tenés hoy. **Stock mínimo**: el sistema te avisa en el Inicio cuando queda menos.
- **Costo**: lo que te cuesta a vos (con IVA incluido).
- **Precio de venta** y **Ganancia sobre el costo (%)**: están conectados. Escribís el **precio** y te dice el porcentaje de ganancia, o escribís el **porcentaje** y te calcula el precio. Cada producto tiene el suyo.

Tocá **Crear producto**, o **Guardar y cargar otro** para seguir con el siguiente sin volver atrás.

> El código de barras es opcional: si no usás lector, dejalo vacío. Para vender buscás por nombre.

### Cargar muchos productos de una vez (Excel)
Para el arranque conviene no cargar uno por uno. Usá la **planilla para cargar productos** (archivo «4 - Planilla para cargar productos.xlsx», que también se baja desde **Productos → Importar**).

1. Abrila en Excel o en Google Sheets. En la hoja **Productos** completá una fila por producto (solo el **Nombre** es obligatorio). La hoja «Cómo completar» explica cada columna y «Ejemplo» muestra cómo se ve.
2. **Costo** y **Precio de venta** con IVA incluido, solo números. **Unidad** e **IVA** se eligen de una lista. En **Stock** va lo que tenés hoy.
3. Guardala como Excel (`.xlsx`). Hasta **500 productos** por archivo; si tenés más, hacelo en tandas.
4. En el sistema: **Productos → Importar** → elegí el archivo → **Ver vista previa**. Te muestra cuántos productos nuevos hay y, si alguna fila tiene un problema, **cuál es y qué le pasa**.
5. Si está todo bien, **Confirmar**. Las filas con error se omiten y las demás se cargan; corregís esas y las importás de nuevo.

> Si importás un producto con un **código que ya existe**, se actualiza ese producto en vez de crear otro. Eso sirve para corregir precios o costos de a muchos.

Para cambiar un precio más adelante: **Productos →** tocá el producto → cambiá el precio → **Guardar cambios**. Queda registrado quién lo cambió y cuándo.

---

## 4. Un día de trabajo

### a) Abrir la caja (siempre, antes de vender)
**Caja → Abrir caja.** Poné el **efectivo con el que arrancás** (lo que hay en el cajón) y tocá **Abrir caja**. Sin caja abierta no se puede vender.

### b) Vender
1. **Vender** (menú o botón **Nueva venta** en el Inicio).
2. Escribí parte del nombre del producto. Aparece la lista: tocá el producto o apretá **Enter** para agregarlo. Si lo agregás de nuevo, suma uno más. Con **+ / −** cambiás la cantidad; el tachito lo saca.
3. Cuando está todo, tocá **Cobrar** (o **F8** en la compu).
4. Elegí cómo paga:
   - **Efectivo:** escribí **Paga con** cuánto te dio; el sistema muestra el **vuelto**. Si paga justo, dejalo vacío.
   - **Transferencia / Tarjeta / Mercado Pago:** tocá el botón del medio.
   - **Pago dividido:** tocá **+ Dividir el pago en otro medio**. Escribí cuánto paga con el primer medio y la última fila se completa sola con el resto.
5. **Confirmar venta.** Aparece «¡Venta registrada!» (con el vuelto si corresponde). Desde ahí podés imprimir el **Ticket 80 mm** o la versión **A4**.

Atajos en la compu: **F2** buscar · **Enter** agregar · **F8** cobrar · **Esc** cancelar.

> El stock se descuenta solo. Si vendés algo que figura sin stock, el sistema avisa y la venta se registra igual (a menos que la dueña haya desactivado esa opción).

### c) Presupuesto (cotización)
**Presupuestos → Nuevo presupuesto.** Armalo como una venta, poné el nombre del cliente (opcional) y **Guardar presupuesto**. Se puede imprimir. **No descuenta stock ni toca la caja.** Si el cliente acepta: abrilo y tocá **Convertir en venta** (con los precios del presupuesto). Vale por los días que se configuraron (7 por defecto).

### d) Gastos o retiros de la caja
**Caja → Ingreso o egreso manual.** Por ejemplo, si sacás plata para pagar al flete o comprar bolsas: tipo **Sale plata**, medio **Efectivo**, categoría, monto y descripción. Así el cierre da bien.

### e) Cerrar la caja (al terminar)
**Caja → Cerrar caja.** Contá el efectivo del cajón y escribí cuánto hay. El sistema compara con lo que **debería** haber y muestra la **diferencia** (sobra/falta). Queda el **reporte de caja** para imprimir o guardar. También te muestra cuánto entró por transferencia, tarjeta y Mercado Pago.

---

## 5. Cuando algo salió mal (encargado o dueña)

- **Me equivoqué en una venta:** **Ventas →** tocá la venta → **Anular venta** → escribí el motivo. Se devuelve el stock y la plata sale de **tu caja abierta** (por eso tenés que tener la caja abierta). La venta queda marcada como anulada; **nada se borra**.
- **El cliente devuelve algo:** misma pantalla → **Devolver productos** → poné cuántos vuelven y por qué medio se le devuelve la plata.

---

## 6. Clientes y cuenta corriente

Para vender «a cuenta» (fiado) el cliente tiene que estar cargado.

- **Cargar un cliente:** menú **Clientes → Nuevo cliente** (nombre; lo demás es opcional). También se puede crear al vender: en la pantalla de venta tocá **Cliente** (o **F4**) y **+ Cliente nuevo**.
- **Límite de crédito:** en la ficha del cliente (encargado/dueña). Vacío = sin límite; **0** = no se le puede vender a cuenta. Los clientes que crea una vendedora arrancan con límite 0.
- **Vender a cuenta:** elegí el cliente en la venta, y al cobrar tocá **Cuenta corriente**. Se puede combinar con otro medio (por ejemplo, una parte en efectivo y el resto a cuenta). Si se pasa del límite, pide el usuario y la clave de un encargado para autorizar.
- **Cobrar lo que debe:** **Clientes →** tocá el cliente → **Registrar un pago**. Necesitás la caja abierta: lo que cobra entra a tu caja (en el medio con que pagó). Si se equivocaron, el encargado puede **anular el pago**.
- **Quiénes me deben:** **Clientes → Deudores** (y una tarjeta en el Inicio), con la fecha de la deuda más vieja.
- **Resumen de cuenta:** en la ficha del cliente, **Resumen de cuenta** (botón arriba) para imprimirlo y dárselo o mandárselo.

## 7. Proveedores y compras (encargado o dueña)

- **Cargar una compra:** **Compras → Nueva compra**. Elegí el proveedor, agregá los productos con **cantidad** y **costo** (con IVA incluido) y tocá **Confirmar compra**. El stock sube solo.
  - **Actualizar el costo de los productos:** si lo dejás tildado, el costo de cada producto pasa a ser el de esta compra y el precio de venta se recalcula en los productos que usan margen.
  - **Pagar ahora:** si no lo tildás, la compra queda **a pagar** en la cuenta corriente del proveedor. Si pagás en efectivo, sale de tu caja abierta.
- **Pagarle a un proveedor:** **Proveedores →** tocá el proveedor → **Registrar un pago**. La ficha muestra cuánto le debés y el historial.
- **Me equivoqué en una compra:** **Compras →** la compra → **Anular compra** (solo si todavía tenés ese stock sin vender).

## 8. Stock y precios

- **Ajustar stock** (rotura, vencimiento, robo, conteo del inventario): **Productos → Ajustar stock**. Elegí el producto, si **sumás**, **restás** o **dejás en** una cantidad, y el motivo. Queda registrado quién lo hizo.
- **Subir precios de golpe:** **Productos → Actualizar precios**. Elegí un porcentaje, y si querés filtrar por categoría, marca o proveedor. Primero ves una **vista previa** de cómo queda cada producto y recién después lo **aplicás**. Si cambiás algo, hay que volver a mirar la vista previa.

## 9. Gastos

**Gastos** (menú; encargado/dueña): alquiler, servicios, sueldos, impuestos y otros. Cargá fecha, categoría, monto y detalle. Si lo pagaste con efectivo del cajón, tildá **Lo pagué en efectivo de la caja** así el cierre cuadra. Un gasto no se borra: se **anula** con un motivo.

## 10. Reportes y ganancia (encargado o dueña)

- **Inicio:** ventas de hoy y del mes (comparadas con el mismo tramo del mes pasado), ticket promedio, ganancia del mes, quién te debe y qué falta reponer.
- **Reportes:** elegí uno, cambiá las fechas (o tocá **Hoy, Ayer, Esta semana, Este mes, Mes pasado**) y podés **Imprimir**, bajarlo a **Excel** o **CSV**.
  - *Ventas por día / vendedor / medio de pago / categoría*, *productos más y menos vendidos*.
  - *Ganancia por día y por producto*: **ventas − costo − comisión del posnet/Mercado Pago**; al final, el resultado después de los gastos. Se usa el costo que tenía el producto **el día que se vendió**, aunque después suba.
  - *Valor del stock* (a costo y a precio de venta), *productos con poco stock*, *lo que te deben los clientes*, *lo que le debés a proveedores*, *ingresos y egresos de caja*, *gastos por categoría*.
- Las ventas anuladas no cuentan y las devoluciones se descuentan de la venta original.
- Una vendedora ve solo **Mis ventas de hoy**.

## 11. Consultar lo de siempre

- **Ventas:** lista con filtros por fecha, cliente, medio de pago, producto, etc. En cada venta (encargado/dueña) se puede **cargar el comprobante** (factura A/B/C) si lo emitiste por fuera.
- **Productos:** buscá por nombre; el filtro **Stock bajo** muestra lo que hay que reponer.

## 12. Copias de seguridad (solo la dueña)

**Configuración → Copias de seguridad.**
- **Descargar mis datos (Excel):** una vez por semana, guardalo en tu compu o en un pendrive. Es una copia legible de todo (productos, ventas, clientes, gastos, caja).
- La base de datos además guarda sola un historial y se puede volver atrás a un momento anterior (lo hace quien administra el sistema; explicación en el README).
- No compartas esos archivos: tienen datos de tus clientes.

## 13. Dudas frecuentes

**No me deja vender.** Revisá que tengas la **caja abierta** (Caja → Abrir caja) y que el producto tenga **precio**.

**No me deja vender a cuenta.** El cliente tiene que estar elegido en la venta, y su límite de crédito tiene que alcanzar (o pedir autorización a un encargado).

**El producto no aparece en la búsqueda.** Puede estar dado de baja o escrito distinto; probá con una parte del nombre.

**Me equivoqué al cargar un precio.** Productos → el producto → corregí el precio → Guardar.

**En el cierre de caja falta o sobra plata.** Revisá en **Caja → Movimientos** si falta registrar un retiro o un gasto, o si se dio mal un vuelto. Si hace falta, repasá las ventas del día en **Ventas**.

**La ganancia me da distinta a la que esperaba.** Recordá que descuenta el **costo** de cada producto (revisá que estén bien cargados), la **comisión** del posnet/Mercado Pago (Configuración → Medios de pago) y que el reporte «después de gastos» resta los gastos cargados.

---

### Recomendaciones
- Cada persona usa **su propio usuario** (así cada caja y cada venta quedan a nombre de quien las hizo).
- Cerrá la caja todos los días.
- Bajá tus datos en Excel una vez por semana.
- No compartas tu contraseña.
