/**
 * (controllo di qualità del 16/12/2026, n. 27) Elenco dei paesi per il check-in, nella lingua della pagina: molti clienti
 * non conoscono la sigla di due lettere che il gestionale vuole per il paese della patente. Le sigle sono quelle ISO
 * 3166-1 che il browser sa nominare (`Intl.DisplayNames`); il valore mandato resta la sigla, come prima.
 */

/** Sigle che il browser nomina ma non sono paesi da scegliere: vecchie (doppioni), gruppi, territori senza patente propria. */
const ESCLUSE = new Set([
  // vecchie sigle, oggi doppioni di un paese
  "AN", "BU", "CS", "DD", "DY", "FX", "HV", "NH", "RH", "SU", "TP", "UK", "VD", "YD", "YU", "ZR",
  // gruppi e codici tecnici
  "EU", "EZ", "UN", "QO", "XA", "XB", "ZZ",
  // territori con sigla riservata, non paesi
  "AC", "CP", "CQ", "DG", "EA", "IC", "TA",
]);

export type Paese = { codice: string; nome: string };

const memoria = new Map<string, Paese[]>();

export function paesi(locale: string): Paese[] {
  const giaFatto = memoria.get(locale);
  if (giaFatto) return giaFatto;
  let nomi: Intl.DisplayNames;
  try {
    nomi = new Intl.DisplayNames([locale], { type: "region", fallback: "none" });
  } catch {
    return [];
  }
  const out: Paese[] = [];
  for (let a = 65; a <= 90; a++)
    for (let b = 65; b <= 90; b++) {
      const codice = String.fromCharCode(a, b);
      if (ESCLUSE.has(codice)) continue;
      let nome: string | undefined;
      try {
        nome = nomi.of(codice);
      } catch {
        nome = undefined;
      }
      if (nome && nome !== codice) out.push({ codice, nome });
    }
  const ordine = new Intl.Collator(locale);
  out.sort((x, y) => ordine.compare(x.nome, y.nome));
  memoria.set(locale, out);
  return out;
}
