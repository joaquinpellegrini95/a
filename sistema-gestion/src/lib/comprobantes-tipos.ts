import type { TipoComprobante } from "@prisma/client";

export const TIPOS_COMPROBANTE: { valor: TipoComprobante; etiqueta: string }[] = [
  { valor: "A", etiqueta: "Factura A" },
  { valor: "B", etiqueta: "Factura B" },
  { valor: "C", etiqueta: "Factura C" },
  { valor: "TICKET", etiqueta: "Ticket" },
];
