/**
 * Evento del ritiro per il calendario (.ics), preparato nel browser: nessun servizio esterno e nessun dato del cliente
 * nel file, solo numero di prenotazione, sede e orari (demo: «Aggiungi al calendario»).
 */
export type EventoNoleggio = {
  codice: string;
  titolo: string;
  luogo: string;
  dal: string;
  al: string;
};

/** Testo di un campo: virgole, punti e virgola, barre e a capo si proteggono (RFC 5545). */
function testo(v: string): string {
  return v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

const utc = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

/** Le righe oltre 75 byte si spezzano (RFC 5545): cinese, russo e arabo occupano più byte per lettera. */
function piega(riga: string): string {
  const enc = new TextEncoder();
  const parti: string[] = [];
  let ora = "";
  for (const c of riga) {
    if (enc.encode(ora + c).length > 73) {
      parti.push(ora);
      ora = "";
    }
    ora += c;
  }
  parti.push(ora);
  return parti.join("\r\n ");
}

export function fileCalendario(e: EventoNoleggio, adesso = new Date()): string {
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//We Rent//Sito//IT",
      "BEGIN:VEVENT",
      `UID:${testo(e.codice)}@werentsrl.com`,
      `DTSTAMP:${utc(adesso)}`,
      `DTSTART:${utc(new Date(e.dal))}`,
      `DTEND:${utc(new Date(e.al))}`,
      `SUMMARY:${testo(e.titolo)}`,
      `LOCATION:${testo(e.luogo)}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(piega)
      .join("\r\n") + "\r\n"
  );
}

export function scaricaCalendario(e: EventoNoleggio): void {
  const url = URL.createObjectURL(
    new Blob([fileCalendario(e)], { type: "text/calendar;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `${e.codice}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
