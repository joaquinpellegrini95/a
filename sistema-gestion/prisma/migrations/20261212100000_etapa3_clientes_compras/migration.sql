
-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('DNI', 'CUIT', 'CUIL');

-- CreateEnum
CREATE TYPE "TipoMovimientoCuenta" AS ENUM ('CARGO', 'PAGO', 'AJUSTE');

-- CreateEnum
CREATE TYPE "EstadoCompra" AS ENUM ('CONFIRMADA', 'ANULADA');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OrigenMovimientoCaja" ADD VALUE 'COBRO_CLIENTE';
ALTER TYPE "OrigenMovimientoCaja" ADD VALUE 'ANULACION_COBRO';
ALTER TYPE "OrigenMovimientoCaja" ADD VALUE 'PAGO_PROVEEDOR';
ALTER TYPE "OrigenMovimientoCaja" ADD VALUE 'ANULACION_PAGO_PROVEEDOR';

-- AlterTable
ALTER TABLE "ventas" ADD COLUMN     "clienteId" INTEGER;

-- CreateTable
CREATE TABLE "clientes" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipoDocumento" "TipoDocumento",
    "documento" TEXT,
    "condicionIva" "CondicionIva" NOT NULL DEFAULT 'CONSUMIDOR_FINAL',
    "telefono" TEXT,
    "email" TEXT,
    "direccion" TEXT,
    "limiteCredito" DECIMAL(14,2),
    "notas" TEXT,
    "saldo" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cta_cte_clientes" (
    "id" SERIAL NOT NULL,
    "clienteId" INTEGER NOT NULL,
    "tipo" "TipoMovimientoCuenta" NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "saldo" DECIMAL(14,2) NOT NULL,
    "ventaId" INTEGER,
    "pagoClienteId" INTEGER,
    "descripcion" TEXT,
    "usuarioId" INTEGER NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cta_cte_clientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagos_clientes" (
    "id" SERIAL NOT NULL,
    "clienteId" INTEGER NOT NULL,
    "medioPagoId" INTEGER NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "cajaId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "observaciones" TEXT,
    "anuladoEn" TIMESTAMP(3),
    "anuladoPorId" INTEGER,
    "motivoAnulacion" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pagos_clientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compras" (
    "id" SERIAL NOT NULL,
    "numero" INTEGER NOT NULL,
    "proveedorId" INTEGER NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "tipoComprobante" TEXT,
    "numeroComprobante" TEXT,
    "total" DECIMAL(14,2) NOT NULL,
    "estado" "EstadoCompra" NOT NULL DEFAULT 'CONFIRMADA',
    "actualizoCostos" BOOLEAN NOT NULL DEFAULT false,
    "observaciones" TEXT,
    "usuarioId" INTEGER NOT NULL,
    "anuladaEn" TIMESTAMP(3),
    "anuladaPorId" INTEGER,
    "motivoAnulacion" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "compras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compras_items" (
    "id" SERIAL NOT NULL,
    "compraId" INTEGER NOT NULL,
    "productoId" INTEGER NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "cantidad" DECIMAL(14,3) NOT NULL,
    "costoUnitario" DECIMAL(14,2) NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "compras_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cta_cte_proveedores" (
    "id" SERIAL NOT NULL,
    "proveedorId" INTEGER NOT NULL,
    "tipo" "TipoMovimientoCuenta" NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "saldo" DECIMAL(14,2) NOT NULL,
    "compraId" INTEGER,
    "pagoProveedorId" INTEGER,
    "descripcion" TEXT,
    "usuarioId" INTEGER NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cta_cte_proveedores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagos_proveedores" (
    "id" SERIAL NOT NULL,
    "proveedorId" INTEGER NOT NULL,
    "medioPagoId" INTEGER NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "cajaId" INTEGER,
    "usuarioId" INTEGER NOT NULL,
    "observaciones" TEXT,
    "anuladoEn" TIMESTAMP(3),
    "anuladoPorId" INTEGER,
    "motivoAnulacion" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pagos_proveedores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "clientes_nombre_idx" ON "clientes"("nombre");

-- CreateIndex
CREATE INDEX "cta_cte_clientes_clienteId_id_idx" ON "cta_cte_clientes"("clienteId", "id");

-- CreateIndex
CREATE INDEX "pagos_clientes_clienteId_idx" ON "pagos_clientes"("clienteId");

-- CreateIndex
CREATE UNIQUE INDEX "compras_numero_key" ON "compras"("numero");

-- CreateIndex
CREATE INDEX "compras_proveedorId_idx" ON "compras"("proveedorId");

-- CreateIndex
CREATE INDEX "compras_fecha_idx" ON "compras"("fecha");

-- CreateIndex
CREATE INDEX "compras_items_compraId_idx" ON "compras_items"("compraId");

-- CreateIndex
CREATE INDEX "cta_cte_proveedores_proveedorId_id_idx" ON "cta_cte_proveedores"("proveedorId", "id");

-- CreateIndex
CREATE INDEX "pagos_proveedores_proveedorId_idx" ON "pagos_proveedores"("proveedorId");

-- CreateIndex
CREATE INDEX "ventas_clienteId_idx" ON "ventas"("clienteId");

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cta_cte_clientes" ADD CONSTRAINT "cta_cte_clientes_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cta_cte_clientes" ADD CONSTRAINT "cta_cte_clientes_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cta_cte_clientes" ADD CONSTRAINT "cta_cte_clientes_pagoClienteId_fkey" FOREIGN KEY ("pagoClienteId") REFERENCES "pagos_clientes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cta_cte_clientes" ADD CONSTRAINT "cta_cte_clientes_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_clientes" ADD CONSTRAINT "pagos_clientes_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_clientes" ADD CONSTRAINT "pagos_clientes_medioPagoId_fkey" FOREIGN KEY ("medioPagoId") REFERENCES "medios_pago"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_clientes" ADD CONSTRAINT "pagos_clientes_cajaId_fkey" FOREIGN KEY ("cajaId") REFERENCES "cajas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_clientes" ADD CONSTRAINT "pagos_clientes_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras" ADD CONSTRAINT "compras_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "proveedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras" ADD CONSTRAINT "compras_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_items" ADD CONSTRAINT "compras_items_compraId_fkey" FOREIGN KEY ("compraId") REFERENCES "compras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_items" ADD CONSTRAINT "compras_items_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cta_cte_proveedores" ADD CONSTRAINT "cta_cte_proveedores_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "proveedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cta_cte_proveedores" ADD CONSTRAINT "cta_cte_proveedores_compraId_fkey" FOREIGN KEY ("compraId") REFERENCES "compras"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cta_cte_proveedores" ADD CONSTRAINT "cta_cte_proveedores_pagoProveedorId_fkey" FOREIGN KEY ("pagoProveedorId") REFERENCES "pagos_proveedores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cta_cte_proveedores" ADD CONSTRAINT "cta_cte_proveedores_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_proveedores" ADD CONSTRAINT "pagos_proveedores_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "proveedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_proveedores" ADD CONSTRAINT "pagos_proveedores_medioPagoId_fkey" FOREIGN KEY ("medioPagoId") REFERENCES "medios_pago"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_proveedores" ADD CONSTRAINT "pagos_proveedores_cajaId_fkey" FOREIGN KEY ("cajaId") REFERENCES "cajas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos_proveedores" ADD CONSTRAINT "pagos_proveedores_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Con clientes y cuenta corriente, el medio "Cuenta corriente" (desactivado en la Etapa 2) se habilita.
UPDATE "medios_pago" SET "activo" = true WHERE "tipo" = 'CUENTA_CORRIENTE' AND "nombre" = 'Cuenta corriente';
