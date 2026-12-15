/**
 * Nome di una riga del prezzo nella lingua della pagina. Il gestionale scrive `label` solo in italiano e in inglese
 * (API-SITO.md, «Righe del prezzo nella lingua del sito»): per le altre 7 lingue si parte dal `code`. Gli extra
 * hanno già il nome del catalogo e i codici sconto il loro: per questi, e per i codici che non si conoscono, resta `label`.
 */
import type { Lingua } from "@/i18n/lingue";
import type { WLine } from "@/lib/werent-booking.functions";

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

export function nomeRiga(
  l: Pick<WLine, "code" | "label" | "quantity">,
  lingua: Lingua,
  t: (chiave: string, valori?: Record<string, string | number>) => string,
  tp: (chiave: string, n: number) => string,
): string {
  if (lingua === "it" || lingua === "en") return l.label;
  if (!l.code || !(RIGHE_TRADOTTE as readonly string[]).includes(l.code)) return l.label;
  if (l.code === "protezione")
    return (
      t("sito.riga.protezione", { nome: l.label.replace(/^(Protection|Protezione)\s+/, "") }) ||
      l.label
    );
  const nome = t(`sito.riga.${l.code}`);
  if (!nome) return l.label;
  if (l.code === "noleggio" && l.quantity > 0)
    return `${nome} · ${tp("plurale.giorni", l.quantity)}`;
  // La percentuale dello sconto è scritta solo dentro il testo: si conserva.
  const perCento = l.code.startsWith("sconto_") ? /\([\d.,]+\s*%\)/.exec(l.label)?.[0] : undefined;
  return perCento ? `${nome} ${perCento}` : nome;
}
