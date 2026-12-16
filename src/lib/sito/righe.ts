/**
 * Nome di una riga del prezzo nella lingua della pagina. Il gestionale scrive `label` solo in italiano e in inglese
 * (API-SITO.md, «Righe del prezzo nella lingua del sito»): per le altre 7 lingue si parte dal `code`. Gli extra
 * hanno già il nome del catalogo e i codici sconto il loro: per questi, e per i codici che non si conoscono, resta `label`.
 * (revisione del 15/12/2026) `GET /bookings/:code` manda il `code` solo dalla 1.0.267: prima si ricava da `kind` e dal testo.
 */
import type { Lingua } from "@/i18n/lingue";
import type { WLine, WProtection } from "@/lib/werent-booking.functions";

export const RIGHE_TRADOTTE = [
  "noleggio",
  "protezione",
  "eta",
  "one_way",
  "fuori_orario_ritiro",
  "fuori_orario_riconsegna",
  "sconto_anticipo",
  "sconto_werent_first",
  "sconto_manuale",
] as const;

/** Codice di una riga che arriva senza: dal tipo, e dove il tipo non basta dalle parole (italiane o inglesi) del gestionale. */
function codiceRiga(l: Pick<WLine, "kind" | "code" | "label">): string | null {
  if (l.code) return l.code;
  if (["noleggio", "protezione", "eta", "one_way"].includes(l.kind)) return l.kind;
  if (l.kind === "fuori_orario")
    return /^(Ritiro|After-hours pick-up)/i.test(l.label) ? "fuori_orario_ritiro" : "fuori_orario_riconsegna";
  if (l.kind === "sconto") {
    if (/^(Prenotazione anticipata|Early booking)/i.test(l.label)) return "sconto_anticipo";
    if (/^WeRent First/i.test(l.label)) return "sconto_werent_first";
    if (/^(Sconto manuale|Discount$)/i.test(l.label)) return "sconto_manuale";
  }
  return null;
}

/** «Nessuna protezione» del gestionale: stesso riconoscimento dal codice (protection-deductibles.ts, `isNoProtection`). */
export const senzaProtezione = (p: Pick<WProtection, "code"> | null | undefined): boolean => /^NESSUNA(_|$)/.test(p?.code ?? "");

/**
 * (prova da cliente del 16/12/2026, n. 1) Il gestionale non manda la riga di una protezione a costo zero: chi resta senza
 * protezione non lo leggeva da nessuna parte. `mancante`: la riga «Protezione: nessuna» va aggiunta, a 0 €. `franchigia`: la
 * franchigia si scrive sotto la riga della protezione, ma non se le righe sono ancora quelle della scelta di prima.
 */
export function rigaProtezione(
  lines: Pick<WLine, "kind">[],
  protezione: Pick<WProtection, "code"> | null | undefined,
): { mancante: boolean; franchigia: boolean } {
  const presente = lines.some((l) => l.kind === "protezione");
  const senza = senzaProtezione(protezione);
  return { mancante: senza && !presente, franchigia: Boolean(protezione) && senza !== presente };
}

export function nomeRiga(
  l: Pick<WLine, "kind" | "code" | "label" | "quantity">,
  lingua: Lingua,
  t: (chiave: string, valori?: Record<string, string | number>) => string,
  tp: (chiave: string, n: number) => string,
): string {
  if (lingua === "it" || lingua === "en") return l.label;
  const code = codiceRiga(l);
  if (!code || !(RIGHE_TRADOTTE as readonly string[]).includes(code)) return l.label;
  if (code === "protezione")
    return (
      t("sito.riga.protezione", { nome: l.label.replace(/^(Protection|Protezione)\s+/, "") }) ||
      l.label
    );
  const nome = t(`sito.riga.${code}`);
  if (!nome) return l.label;
  // I giorni solo se li dice anche il gestionale: la riga delle prenotazioni importate ha quantità 1 e non vuol dire «1 giorno».
  if (code === "noleggio" && l.quantity > 0 && /\d/.test(l.label))
    return `${nome} · ${tp("plurale.giorni", l.quantity)}`;
  // La percentuale dello sconto è scritta solo dentro il testo: si conserva.
  const perCento = code.startsWith("sconto_") ? /\([\d.,]+\s*%\)/.exec(l.label)?.[0] : undefined;
  return perCento ? `${nome} ${perCento}` : nome;
}
