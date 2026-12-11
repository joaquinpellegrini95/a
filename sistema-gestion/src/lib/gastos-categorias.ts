import type { CategoriaGasto } from "@prisma/client";

export const CATEGORIAS_GASTO: { valor: CategoriaGasto; etiqueta: string }[] = [
  { valor: "ALQUILER", etiqueta: "Alquiler" },
  { valor: "SERVICIOS", etiqueta: "Servicios (luz, gas, internet…)" },
  { valor: "SUELDOS", etiqueta: "Sueldos" },
  { valor: "IMPUESTOS", etiqueta: "Impuestos" },
  { valor: "MERCADERIA_VARIOS", etiqueta: "Insumos y varios del local" },
  { valor: "OTROS", etiqueta: "Otros" },
];

export const ETIQUETA_CATEGORIA_GASTO: Record<CategoriaGasto, string> = Object.fromEntries(
  CATEGORIAS_GASTO.map((c) => [c.valor, c.etiqueta]),
) as Record<CategoriaGasto, string>;
