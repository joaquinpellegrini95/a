-- AlterTable
ALTER TABLE "medios_pago" ADD COLUMN     "comisionPorcentaje" DECIMAL(5,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ventas_pagos" ADD COLUMN     "comision" DECIMAL(14,2) NOT NULL DEFAULT 0;
