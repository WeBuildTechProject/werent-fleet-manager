/**
 * Funzioni pure dei testi (senza React): scelta delle chiavi, riserva tra lingue, segnaposto e plurali.
 * Stesse regole della demo (`WeRent-demo/sito/js/lingue.js`): se un testo manca o è vuoto si usa l'inglese, poi
 * l'italiano; mai la chiave grezza. Plurali con Intl.PluralRules (italiano 2 forme, russo 3, arabo 6, cinese 1).
 */
import { infoLingua, type Lingua } from "./lingue";

export type Dizionario = Record<string, unknown>;
/** Testi già risolti per una lingua: solo le chiavi chieste, con la riserva già applicata. */
export type Testi = Record<string, string | string[]>;
export type Valori = Record<string, string | number>;

/**
 * Una voce che finisce con «.» o «_» è un prefisso (`m_`, `disegnaPiede.`); le altre sono chiavi esatte.
 * Così il browser riceve solo i testi che la pagina usa, non le quasi 3.000 chiavi della lingua.
 */
export function chiaveChiesta(chiave: string, richieste: readonly string[]): boolean {
  return richieste.some((r) =>
    r.endsWith(".") || r.endsWith("_") ? chiave.startsWith(r) : chiave === r,
  );
}

function valoreUsabile(v: unknown): v is string | string[] {
  if (typeof v === "string") return v !== "";
  return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string");
}

const PLURALE = /^(plurale\..+)\.(zero|one|two|few|many|other)$/;

/**
 * `catena`: dizionari in ordine di precedenza (lingua scelta, poi inglese, poi italiano).
 * Per i plurali si prende tutto il gruppo di forme dalla prima lingua che lo ha: le forme di lingue diverse non si
 * mescolano (le regole di scelta sono quelle della lingua della pagina).
 */
export function risolviTesti(catena: readonly Dizionario[], richieste: readonly string[]): Testi {
  const out: Testi = {};
  const basiPlurali = new Map<string, number>();
  catena.forEach((diz, i) => {
    for (const k of Object.keys(diz)) {
      const m = PLURALE.exec(k);
      if (m && valoreUsabile(diz[k]) && !basiPlurali.has(m[1]!)) basiPlurali.set(m[1]!, i);
    }
  });
  for (let i = catena.length - 1; i >= 0; i--) {
    const diz = catena[i]!;
    for (const [k, v] of Object.entries(diz)) {
      if (!valoreUsabile(v) || !chiaveChiesta(k, richieste)) continue;
      const m = PLURALE.exec(k);
      if (m && basiPlurali.get(m[1]!) !== i) continue;
      out[k] = v;
    }
  }
  return out;
}

/** Segnaposto `{nome}`: si sostituiscono solo quelli forniti, gli altri restano visibili (errore da correggere). */
export function riempi(testo: string, valori?: Valori): string {
  if (!valori) return testo;
  return testo.replace(/\{([a-zA-Z0-9_]+)\}/g, (intero, nome: string) =>
    Object.prototype.hasOwnProperty.call(valori, nome) ? String(valori[nome]) : intero,
  );
}

/** Segnaposto presenti in un testo (per il controllo delle lingue). */
export function segnaposto(testo: string): string[] {
  return [...new Set([...testo.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]!))].sort();
}

export type Traduttore = {
  /** Testo della chiave nella lingua della pagina, con i segnaposto riempiti; stringa vuota se manca ovunque. */
  t: (chiave: string, valori?: Valori) => string;
  /** Plurale: `tp("plurale.giorni", 3)`; `{n}` è il numero scritto nel formato della lingua. */
  tp: (base: string, n: number, valori?: Valori) => string;
  /** Elenchi (mesi, giorni) se la lingua li ha. */
  lista: (chiave: string) => string[] | null;
};

const regole = new Map<string, Intl.PluralRules>();
function regolaPlurale(locale: string): Intl.PluralRules {
  let r = regole.get(locale);
  if (!r) {
    r = new Intl.PluralRules(locale);
    regole.set(locale, r);
  }
  return r;
}

export function creaTraduttore(
  lingua: Lingua,
  testi: Testi,
  segnalaMancante?: (chiave: string) => void,
): Traduttore {
  const { locale } = infoLingua(lingua);
  const t = (chiave: string, valori?: Valori) => {
    const v = testi[chiave];
    if (typeof v !== "string") {
      segnalaMancante?.(chiave);
      return "";
    }
    return riempi(v, valori);
  };
  const tp = (base: string, n: number, valori?: Valori) => {
    const forma = regolaPlurale(locale).select(n);
    const v = testi[`${base}.${forma}`] ?? testi[`${base}.other`];
    if (typeof v !== "string") {
      segnalaMancante?.(base);
      return "";
    }
    return riempi(v, { n: n.toLocaleString(locale), ...valori });
  };
  const lista = (chiave: string) => {
    const v = testi[chiave];
    return Array.isArray(v) ? v : null;
  };
  return { t, tp, lista };
}
