export const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

const fmtFecha = new Intl.DateTimeFormat("es-AR", {
  timeZone: ZONA_HORARIA,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const fmtFechaHora = new Intl.DateTimeFormat("es-AR", {
  timeZone: ZONA_HORARIA,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Las fechas se guardan en UTC y se muestran en hora de Argentina. */
export function formatoFecha(d: Date | string | null | undefined): string {
  return d ? fmtFecha.format(new Date(d)) : "—";
}

export function formatoFechaHora(d: Date | string | null | undefined): string {
  return d ? fmtFechaHora.format(new Date(d)).replace(",", "") : "—";
}
