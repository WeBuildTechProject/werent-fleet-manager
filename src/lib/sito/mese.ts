/** Conti del calendario della ricerca: mesi come `AAAA-MM`, giorni come `AAAA-MM-GG`, sempre in UTC. */
export const meseDi = (giorno: string) => giorno.slice(0, 7);

export function spostaMese(mese: string, n: number): string {
  const [a, m] = mese.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Primo giorno della settimana (1 = lunedì … 7 = domenica). Dove il browser non lo sa dire, lunedì. */
function primoGiorno(locale: string): number {
  const l = new Intl.Locale(locale) as Intl.Locale & {
    getWeekInfo?: () => { firstDay: number };
    weekInfo?: { firstDay: number };
  };
  return l.getWeekInfo?.().firstDay ?? l.weekInfo?.firstDay ?? 1;
}

export function giorniDelMese(mese: string, locale: string, primo = primoGiorno(locale)) {
  const [a, m] = mese.split("-").map(Number) as [number, number];
  const inizio = new Date(Date.UTC(a, m - 1, 1));
  const quanti = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const sett = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  return {
    nome: new Intl.DateTimeFormat(locale, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(inizio),
    // Il 1° gennaio 2024 era un lunedì.
    intestazioni: Array.from({ length: 7 }, (_, i) =>
      sett.format(new Date(Date.UTC(2024, 0, primo + i))),
    ),
    vuoti: ((inizio.getUTCDay() || 7) - primo + 7) % 7,
    giorni: Array.from({ length: quanti }, (_, i) => `${mese}-${String(i + 1).padStart(2, "0")}`),
  };
}
