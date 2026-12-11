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

/** Fecha de hoy en Argentina como "AAAA-MM-DD". */
export function hoyAR(ahora: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA, year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
  return p; // en-CA formatea como AAAA-MM-DD
}

/** Argentina no tiene horario de verano: siempre UTC−3. "2026-12-11" → [11/12 00:00 AR, 12/12 00:00 AR) en UTC. */
export function rangoDiaAR(desde: string, hasta: string = desde): { desde: Date; hasta: Date } {
  const ini = new Date(`${desde}T03:00:00.000Z`);
  const fin = new Date(new Date(`${hasta}T03:00:00.000Z`).getTime() + 24 * 3600 * 1000);
  return { desde: ini, hasta: fin };
}

export function sumarDias(fechaISO: string, dias: number): string {
  const d = new Date(`${fechaISO}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
