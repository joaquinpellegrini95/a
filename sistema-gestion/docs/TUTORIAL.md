# Guía fácil de uso

**Mil Cosas Polirubro** · Sistema de gestión

Esta guía es corta a propósito. Cada tarea tiene pocos pasos. No hace falta saber de computación.

---

## 1. Entrar

1. Abrí el sistema (la dirección te la pasaron; guardala como favorito).
2. Escribí tu **usuario** y tu **contraseña**.
3. Tocá **Ingresar**.

![Pantalla de entrada](img/01-login.jpg)

> **El primer día**, tocá **Mi cuenta** y poné una contraseña tuya.

**Instalarlo como app** (así queda el ícono en el celu o la compu):
- **Celular Android:** abrilo en Chrome → los 3 puntitos ⋮ → **Instalar app**.
- **iPhone:** abrilo en Safari → botón **Compartir** → **Agregar a inicio**.
- **Compu:** en Chrome, tocá el ícono de **Instalar** a la derecha de la barra de arriba.

---

## 2. Antes de empezar (una sola vez)

Hacelo en este orden. Son unos 20 minutos.

1. **Datos del negocio:** *Configuración → Negocio*. Poné nombre, dirección y teléfono.
2. **Comisión de la tarjeta y Mercado Pago:** *Configuración → Medios de pago*. Escribí el porcentaje que te cobran. El cliente paga lo mismo; el sistema lo descuenta de tu ganancia.
3. **Usuarios:** *Configuración → Usuarios*. Creá uno para cada persona. A la empleada ponele **Vendedor**.
4. **Limpiar la prueba:** *Configuración → Empezar a usarlo* (si quedó algo de prueba).
5. **Cargar los productos** (mirá el punto 3).
6. **Cargar proveedores:** *Proveedores → Nuevo*. Alcanza con el nombre y el teléfono.
7. **Confirmar que empezás:** *Configuración → Empezar a usarlo → Ya terminé de probar*.

![Usuarios](img/16-usuarios.jpg)

| Rol | Qué puede hacer |
|---|---|
| **Vendedor** | Vender, abrir y cerrar su caja y ver el stock. **No ve** costos ni ganancias. No cambia precios ni anula ventas. |
| **Encargado** | Todo lo del vendedor, más productos, compras, anular ventas, reportes y gastos. |
| **Administrador** | Todo, incluidos los usuarios y la configuración. |

---

## 3. Cargar los productos

### Muchos de una vez (lo mejor para empezar)

1. Abrí **«4 - Planilla para cargar productos.xlsx»** en Excel o Google Sheets.
2. En la hoja **Productos**, completá **una fila por producto**. Lo único obligatorio es el **Nombre**.
3. Guardala como **Excel (.xlsx)**.
4. En el sistema: **Productos → Importar** → elegí el archivo → **Ver vista previa**.
5. Si está bien, tocá **Importar**.

![Importar](img/10-importar.jpg)

- Costo y precio **con IVA**, solo números.
- Máximo **500 productos** por archivo. Si tenés más, hacelo en dos tandas.
- Si hay un error, el sistema te dice **en qué fila**. Corregí y volvé a subir.

### De a uno

**Productos → Nuevo producto.** Poné el nombre, el costo y el precio de venta (el porcentaje de ganancia se calcula solo), y el stock que tenés. Tocá **Crear producto**.

![Nuevo producto](img/09-producto-nuevo.jpg)

---

## 4. Todos los días

### Al empezar: abrir la caja

1. Tocá **Caja**.
2. Escribí el **efectivo que hay en el cajón**.
3. Tocá **Abrir caja**.

Sin caja abierta no se puede vender.

![Abrir caja](img/03-abrir-caja.jpg)

### Para vender

1. Tocá **Vender**.
2. Escribí parte del nombre. Tocá el producto (o apretá **Enter**).
3. Repetí con cada producto. Con **+** y **−** cambiás la cantidad.
4. Tocá **Cobrar**.

![Buscar y agregar](img/05-venta.jpg)

5. Elegí **cómo paga**. Si es efectivo, escribí cuánto te da y mirá el **vuelto**.
6. Tocá **Confirmar venta**.

![Cobrar](img/06-cobrar.jpg)

7. Si quiere ticket, tocá **Ticket 80 mm**.

![Venta lista](img/07-venta-lista.jpg)

- **Paga con dos medios** (ej. mitad efectivo, mitad tarjeta): tocá **Dividir el pago**.
- **Atajos en la compu:** **F2** buscar · **F8** cobrar · **Esc** cancelar.

### Al terminar: cerrar la caja

1. **Caja → Cerrar caja**.
2. **Contá la plata del cajón** y escribí cuánto hay.
3. El sistema te dice si **sobra o falta**.

![Caja](img/08-caja.jpg)

> Si sacaste plata del cajón (flete, bolsas…), anotalo antes en **Caja → Ingreso o egreso manual**. Si no, la caja no va a cerrar.

---

## 5. Si algo salió mal

Nada se borra: se **anula** y queda registrado.

- **Me equivoqué en una venta:** *Ventas → tocá la venta → Anular venta* → escribí el motivo. (Solo encargado o dueña.)
- **El cliente devuelve algo:** *Ventas → la venta → Devolver productos*.
- **No me deja vender:** ¿abriste la caja? ¿el producto tiene precio?

---

## 6. Fiado (cuenta corriente)

1. **Vender** → tocá **Elegir** (cliente) → buscalo o **+ Cliente nuevo**.
2. Al cobrar, tocá **Cuenta corriente**.
3. Cuando el cliente paga: **Clientes → su nombre → Registrar un pago**.

Para ver **quién te debe**: **Clientes → Deudores**.

![Clientes](img/11-clientes.jpg)

> Cada cliente puede tener un **límite**. Si se pasa, el sistema pide la clave de una encargada.

---

## 7. Cuando llega mercadería (encargado o dueña)

1. **Compras → Nueva compra**.
2. Elegí el **proveedor**.
3. Buscá cada producto y poné **cuántos llegaron** y **a cuánto**.
4. Tocá **Confirmar compra**. El stock sube solo.

![Compra](img/12-compra.jpg)

- Si **todavía no pagaste**, dejá sin tildar «Pagar ahora»: queda como deuda con el proveedor.
- Para pagarle: **Proveedores → su nombre → Registrar un pago**.

**Para corregir el stock** (se rompió algo, se venció): **Productos → Ajustar stock**.

---

## 8. Cuánto gané

- **Inicio:** ventas de hoy y del mes.
- **Reportes:** elegí uno. Cambiá las fechas con **Hoy, Ayer, Este mes…** y podés **imprimirlo** o bajarlo a **Excel**.
- **Ganancia por día:** es lo que vendiste, menos lo que te costó la mercadería, menos lo que cobra la tarjeta, menos los **gastos**.
- **Gastos:** *Gastos* → anotá alquiler, luz, sueldos, etc.

![Ganancia](img/14-ganancia.jpg)

---

## 9. Si te vas de vacaciones

- **La empleada** vende con su usuario **Vendedor**. Abre y cierra su caja. No ve costos ni ganancias.
- **Vos, desde el celu:** cargás **compras**, pagás a **proveedores**, mirás **Reportes** y ves cómo cerró cada caja en **Caja → Cajas cerradas**.

![En el celular](img/19-celu-inicio.jpg)

---

## 10. Copia de seguridad

Una vez por semana: **Configuración → Copias de seguridad → Descargar mis datos**. Guardá el archivo en tu compu. No lo compartas: tiene datos de tus clientes.

---

## Lo que el sistema **no** hace

- **No emite factura electrónica.** La hacés por fuera y acá anotás el número (en la venta, *Cargar el comprobante*).
- **No reemplaza al contador**, pero los reportes en Excel le sirven.
- **Necesita internet.**
