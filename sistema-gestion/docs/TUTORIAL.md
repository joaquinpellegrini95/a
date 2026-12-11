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
| **Vendedor** | Abrir y cerrar *su* caja, vender, hacer presupuestos, imprimir tickets y consultar productos y stock. **No ve costos, ganancias ni proveedores, no cambia precios y no puede anular ventas.** Solo ve sus propias ventas. |
| **Encargado** | Todo lo del vendedor, más cargar y editar productos y precios, ver costos, anular ventas y hacer devoluciones. No toca la configuración ni los usuarios. |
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

## 6. Consultar

- **Inicio:** si la caja está abierta, ventas del día y productos con poco stock.
- **Ventas:** lista con filtros por fecha, medio de pago, producto, etc.
- **Productos:** buscá por nombre; el filtro **Stock bajo** muestra lo que hay que reponer.
- **Proveedores** (encargado/dueña): cargá a quién le comprás, con teléfono y notas.

---

## 7. Dudas frecuentes

**No me deja vender.** Revisá que tengas la **caja abierta** (Caja → Abrir caja) y que el producto tenga **precio**.

**El producto no aparece en la búsqueda.** Puede estar dado de baja o escrito distinto; probá con una parte del nombre.

**Me equivoqué al cargar un precio.** Productos → el producto → corregí el precio → Guardar.

**En el cierre de caja falta o sobra plata.** Revisá en **Caja → Movimientos** si falta registrar un retiro o un gasto, o si se dio mal un vuelto. Si hace falta, repasá las ventas del día en **Ventas**.

**¿Y las cuentas corrientes de clientes, las compras a proveedores y los reportes de ganancia?** Vienen en las próximas etapas.

---

### Recomendaciones
- Cada persona usa **su propio usuario** (así cada caja y cada venta quedan a nombre de quien las hizo).
- Cerrá la caja todos los días.
- No compartas tu contraseña.
