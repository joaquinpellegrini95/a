-- CreateEnum
CREATE TYPE "EstadoVenta" AS ENUM ('CONFIRMADA', 'ANULADA');

-- CreateEnum
CREATE TYPE "EstadoPresupuesto" AS ENUM ('VIGENTE', 'CONVERTIDO', 'ANULADO');

-- CreateEnum
CREATE TYPE "TipoComprobante" AS ENUM ('A', 'B', 'C', 'TICKET');

-- CreateEnum
CREATE TYPE "TipoMovimientoCaja" AS ENUM ('INGRESO', 'EGRESO');

-- CreateEnum
CREATE TYPE "OrigenMovimientoCaja" AS ENUM ('VENTA', 'ANULACION_VENTA', 'DEVOLUCION', 'MANUAL');

-- AlterTable
ALTER TABLE "configuracion" ADD COLUMN     "diasVencimientoPresupuesto" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "permitirDescuentos" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "numeradores" (
    "clave" TEXT NOT NULL,
    "ultimo" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "numeradores_pkey" PRIMARY KEY ("clave")
);

-- CreateTable
CREATE TABLE "cajas" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "abiertaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerradaEn" TIMESTAMP(3),
    "abiertaFlag" INTEGER DEFAULT 1,
    "montoInicial" DECIMAL(14,2) NOT NULL,
    "esperadoPorMedio" JSONB,
    "esperadoEfectivo" DECIMAL(14,2),
    "contadoEfectivo" DECIMAL(14,2),
    "diferencia" DECIMAL(14,2),
    "observaciones" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cajas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_caja" (
    "id" SERIAL NOT NULL,
    "cajaId" INTEGER NOT NULL,
    "tipo" "TipoMovimientoCaja" NOT NULL,
    "origen" "OrigenMovimientoCaja" NOT NULL,
    "medioPagoId" INTEGER NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "categoria" TEXT,
    "descripcion" TEXT,
    "ventaId" INTEGER,
    "devolucionId" INTEGER,
    "usuarioId" INTEGER NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_caja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ventas" (
    "id" SERIAL NOT NULL,
    "numero" INTEGER NOT NULL,
    "estado" "EstadoVenta" NOT NULL DEFAULT 'CONFIRMADA',
    "usuarioId" INTEGER NOT NULL,
    "cajaId" INTEGER NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "descuento" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "recargo" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "redondeo" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "tipoComprobante" "TipoComprobante",
    "puntoVenta" TEXT,
    "numeroComprobante" TEXT,
    "cae" TEXT,
    "caeVencimiento" TIMESTAMP(3),
    "observaciones" TEXT,
    "presupuestoId" INTEGER,
    "anuladaEn" TIMESTAMP(3),
    "anuladaPorId" INTEGER,
    "motivoAnulacion" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ventas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ventas_items" (
    "id" SERIAL NOT NULL,
    "ventaId" INTEGER NOT NULL,
    "productoId" INTEGER NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "cantidad" DECIMAL(14,3) NOT NULL,
    "precioUnitario" DECIMAL(14,2) NOT NULL,
    "descuentoLinea" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "descuentoGeneral" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "neto" DECIMAL(14,2) NOT NULL,
    "costoUnitario" DECIMAL(14,2) NOT NULL,
    "alicuotaIva" DECIMAL(5,2) NOT NULL,
    "cantidadDevuelta" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "montoDevuelto" DECIMAL(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT "ventas_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ventas_pagos" (
    "id" SERIAL NOT NULL,
    "ventaId" INTEGER NOT NULL,
    "medioPagoId" INTEGER NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "recargo" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "entregado" DECIMAL(14,2) NOT NULL,
    "vuelto" DECIMAL(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT "ventas_pagos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devoluciones" (
    "id" SERIAL NOT NULL,
    "ventaId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "cajaId" INTEGER NOT NULL,
    "medioPagoId" INTEGER NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "motivo" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "devoluciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devoluciones_items" (
    "id" SERIAL NOT NULL,
    "devolucionId" INTEGER NOT NULL,
    "ventaItemId" INTEGER NOT NULL,
    "cantidad" DECIMAL(14,3) NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "devoluciones_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "presupuestos" (
    "id" SERIAL NOT NULL,
    "numero" INTEGER NOT NULL,
    "estado" "EstadoPresupuesto" NOT NULL DEFAULT 'VIGENTE',
    "vencimiento" TIMESTAMP(3) NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "clienteNombre" TEXT,
    "observaciones" TEXT,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "descuento" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "presupuestos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "presupuestos_items" (
    "id" SERIAL NOT NULL,
    "presupuestoId" INTEGER NOT NULL,
    "productoId" INTEGER NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "cantidad" DECIMAL(14,3) NOT NULL,
    "precioUnitario" DECIMAL(14,2) NOT NULL,
    "descuentoLinea" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "descuentoGeneral" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "neto" DECIMAL(14,2) NOT NULL,
    "alicuotaIva" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "presupuestos_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cajas_abiertaEn_idx" ON "cajas"("abiertaEn");

-- CreateIndex
CREATE UNIQUE INDEX "cajas_usuarioId_abiertaFlag_key" ON "cajas"("usuarioId", "abiertaFlag");

-- CreateIndex
CREATE INDEX "movimientos_caja_cajaId_idx" ON "movimientos_caja"("cajaId");

-- CreateIndex
CREATE INDEX "movimientos_caja_ventaId_idx" ON "movimientos_caja"("ventaId");

-- CreateIndex
CREATE UNIQUE INDEX "ventas_numero_key" ON "ventas"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "ventas_presupuestoId_key" ON "ventas"("presupuestoId");

-- CreateIndex
CREATE INDEX "ventas_creadoEn_idx" ON "ventas"("creadoEn");

-- CreateIndex
CREATE INDEX "ventas_usuarioId_creadoEn_idx" ON "ventas"("usuarioId", "creadoEn");

-- CreateIndex
CREATE INDEX "ventas_items_ventaId_idx" ON "ventas_items"("ventaId");

-- CreateIndex
CREATE INDEX "ventas_items_productoId_idx" ON "ventas_items"("productoId");

-- CreateIndex
CREATE INDEX "ventas_pagos_ventaId_idx" ON "ventas_pagos"("ventaId");

-- CreateIndex
CREATE INDEX "devoluciones_ventaId_idx" ON "devoluciones"("ventaId");

-- CreateIndex
CREATE UNIQUE INDEX "presupuestos_numero_key" ON "presupuestos"("numero");

-- CreateIndex
CREATE INDEX "presupuestos_creadoEn_idx" ON "presupuestos"("creadoEn");

-- CreateIndex
CREATE INDEX "presupuestos_items_presupuestoId_idx" ON "presupuestos_items"("presupuestoId");

-- AddForeignKey
ALTER TABLE "cajas" ADD CONSTRAINT "cajas_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_caja" ADD CONSTRAINT "movimientos_caja_cajaId_fkey" FOREIGN KEY ("cajaId") REFERENCES "cajas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_caja" ADD CONSTRAINT "movimientos_caja_medioPagoId_fkey" FOREIGN KEY ("medioPagoId") REFERENCES "medios_pago"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_caja" ADD CONSTRAINT "movimientos_caja_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_caja" ADD CONSTRAINT "movimientos_caja_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_anuladaPorId_fkey" FOREIGN KEY ("anuladaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_cajaId_fkey" FOREIGN KEY ("cajaId") REFERENCES "cajas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_presupuestoId_fkey" FOREIGN KEY ("presupuestoId") REFERENCES "presupuestos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas_items" ADD CONSTRAINT "ventas_items_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas_items" ADD CONSTRAINT "ventas_items_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas_pagos" ADD CONSTRAINT "ventas_pagos_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas_pagos" ADD CONSTRAINT "ventas_pagos_medioPagoId_fkey" FOREIGN KEY ("medioPagoId") REFERENCES "medios_pago"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "ventas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_cajaId_fkey" FOREIGN KEY ("cajaId") REFERENCES "cajas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_medioPagoId_fkey" FOREIGN KEY ("medioPagoId") REFERENCES "medios_pago"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devoluciones_items" ADD CONSTRAINT "devoluciones_items_devolucionId_fkey" FOREIGN KEY ("devolucionId") REFERENCES "devoluciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devoluciones_items" ADD CONSTRAINT "devoluciones_items_ventaItemId_fkey" FOREIGN KEY ("ventaItemId") REFERENCES "ventas_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presupuestos_items" ADD CONSTRAINT "presupuestos_items_presupuestoId_fkey" FOREIGN KEY ("presupuestoId") REFERENCES "presupuestos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presupuestos_items" ADD CONSTRAINT "presupuestos_items_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Ajuste de la configuración inicial al negocio (efectivo, transferencia, posnet y Mercado Pago;
-- sin recargos; una sola lista de precios). Solo toca los valores que siguen como los dejó la Etapa 1:
-- si alguien ya los cambió desde Configuración, no se modifican.
-- ---------------------------------------------------------------------------
UPDATE "medios_pago" SET "nombre" = 'Tarjeta (Posnet)'
  WHERE "nombre" = 'Débito' AND "recargoPorcentaje" = 0
    AND NOT EXISTS (SELECT 1 FROM "medios_pago" WHERE "nombre" = 'Tarjeta (Posnet)');
UPDATE "medios_pago" SET "activo" = false
  WHERE "nombre" = 'Crédito' AND "recargoPorcentaje" = 10;
UPDATE "medios_pago" SET "nombre" = 'Mercado Pago'
  WHERE "nombre" = 'Mercado Pago / QR'
    AND NOT EXISTS (SELECT 1 FROM "medios_pago" WHERE "nombre" = 'Mercado Pago');
UPDATE "medios_pago" SET "activo" = false
  WHERE "nombre" = 'Cuenta corriente' AND "tipo" = 'CUENTA_CORRIENTE'; -- se habilita con la Etapa 3
UPDATE "listas_precios" SET "tipo" = 'FIJO', "margen" = 0
  WHERE "esGeneral" = true AND "nombre" = 'Lista general' AND "tipo" = 'MARGEN' AND "margen" = 40;
UPDATE "listas_precios" SET "activo" = false
  WHERE "nombre" = 'Mayorista' AND "tipo" = 'MARGEN' AND "margen" = 25;
UPDATE "medios_pago" SET "orden" = CASE "nombre"
    WHEN 'Efectivo' THEN 1 WHEN 'Transferencia' THEN 2 WHEN 'Tarjeta (Posnet)' THEN 3
    WHEN 'Mercado Pago' THEN 4 WHEN 'Crédito' THEN 8 WHEN 'Cuenta corriente' THEN 9 ELSE "orden" END
  WHERE "nombre" IN ('Efectivo', 'Transferencia', 'Tarjeta (Posnet)', 'Mercado Pago', 'Crédito', 'Cuenta corriente');
