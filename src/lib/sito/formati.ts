/**
 * Prezzi, date e ore nella lingua della pagina (locale delle 9 lingue in src/i18n/lingue.ts; l'arabo con le cifre
 * latine, come nella demo). Gli importi arrivano dal gestionale in centesimi, IVA inclusa.
 */
export function euro(centesimi: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(centesimi / 100);
}

/** «2027-03-01» → «lun 1 mar». */
export function giornoBreve(isoData: string, locale: string): string {
  const [y, m, d] = isoData.split("-").map(Number) as [number, number, number];
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Istante ISO del gestionale → «lun 1 mar, 10:00» all'ora di Roma. */
export function istante(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(new Date(iso));
}

/** Istante ISO → «1 marzo 2027 alle ore 10:00» all'ora di Roma: per dire una data senza ambiguità. */
export function istanteLungo(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso));
}

export function soloOra(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(new Date(iso));
}

/** Nome del giorno della settimana del gestionale (1 = lunedì … 7 = domenica). */
export function nomeGiorno(g: number, locale: string): string {
  // 2027-03-01 è un lunedì.
  return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2027, 2, g)),
  );
}

/** «2026-12-01» → «1 dicembre 2026» (date senza ora, lette come giorno di calendario). Testo non valido: tale e quale. */
export function dataLunga(data: string, locale: string): string {
  const d = /^\d{4}-\d{2}-\d{2}/.test(data) ? new Date(`${data.slice(0, 10)}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime())) return data;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
}
