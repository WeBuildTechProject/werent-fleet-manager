/**
 * Lettura dei dizionari, solo nel server: i json delle 9 lingue (testi della demo, `src/i18n/<lingua>.json`, copiati
 * così come sono) e le aggiunte del sito (`src/i18n/sito/<lingua>.json`). Ogni lingua è un pezzo separato del
 * pacchetto, caricato alla prima richiesta e poi tenuto in memoria. Al browser arrivano solo i testi della pagina,
 * già risolti (`testi.functions.ts`).
 */
import type { Lingua } from "./lingue";
import { risolviTesti, type Dizionario, type Testi } from "./risolvi";

const demo = import.meta.glob<Dizionario>("./*.json", { import: "default" });
const sito = import.meta.glob<Dizionario>("./sito/*.json", { import: "default" });

const caricati = new Map<Lingua, Promise<Dizionario>>();

/** Testi della demo e aggiunte del sito di una lingua, uniti (le aggiunte hanno chiavi «sito.*» proprie). */
export function dizionario(lingua: Lingua): Promise<Dizionario> {
  let p = caricati.get(lingua);
  if (!p) {
    const a = demo[`./${lingua}.json`];
    const b = sito[`./sito/${lingua}.json`];
    p = Promise.all([a ? a() : {}, b ? b() : {}]).then(([x, y]) => ({ ...x, ...y }));
    caricati.set(lingua, p);
  }
  return p;
}

/** Catena di riserva come nella demo: lingua scelta, inglese, italiano. */
export function catena(lingua: Lingua): Lingua[] {
  return [...new Set<Lingua>([lingua, "en", "it"])];
}

const risolti = new Map<string, Testi>();

export async function testiPer(lingua: Lingua, richieste: readonly string[]): Promise<Testi> {
  const chiave = `${lingua}|${[...richieste].sort().join(",")}`;
  const pronto = risolti.get(chiave);
  if (pronto) return pronto;
  const dizionari = await Promise.all(catena(lingua).map(dizionario));
  const testi = risolviTesti(dizionari, richieste);
  // Le combinazioni sono poche (gruppi fissi nel codice), ma si mette comunque un tetto alla memoria.
  if (risolti.size > 200) risolti.clear();
  risolti.set(chiave, testi);
  return testi;
}
