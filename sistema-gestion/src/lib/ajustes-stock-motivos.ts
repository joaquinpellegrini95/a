/** Motivos de ajuste de stock (archivo aparte para poder usarlo también en el navegador). */
export const MOTIVOS_AJUSTE = ["Rotura", "Vencimiento", "Robo o pérdida", "Conteo de inventario", "Otro"] as const;
export type MotivoAjuste = (typeof MOTIVOS_AJUSTE)[number];
