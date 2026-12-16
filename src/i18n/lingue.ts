/**
 * Le 9 lingue del sito (decisione del responsabile del 14/12/2026): italiano senza prefisso negli indirizzi, le altre
 * con il prefisso (`/en/...`, `/ar/...`). Stesse lingue, nomi e formati della demo (`WeRent-demo/sito/js/lingue.js`).
 */

export const CODICI_LINGUA = ["it", "en", "de", "es", "fr", "pt", "ru", "ar", "zh"] as const;
export type Lingua = (typeof CODICI_LINGUA)[number];
export const LINGUA_PREDEFINITA: Lingua = "it";

export type InfoLingua = {
  codice: Lingua;
  /** Nome della lingua scritto nella lingua stessa. */
  nome: string;
  /** Formato di numeri, prezzi e date (Intl). L'arabo usa le cifre latine, come nella demo. */
  locale: string;
  /** Valore di hreflang e di <html lang>. */
  tag: string;
  dir: "ltr" | "rtl";
  /** og:locale */
  og: string;
};

export const LINGUE: readonly InfoLingua[] = [
  { codice: "it", nome: "Italiano", locale: "it-IT", tag: "it", dir: "ltr", og: "it_IT" },
  { codice: "en", nome: "English", locale: "en-GB", tag: "en", dir: "ltr", og: "en_GB" },
  { codice: "de", nome: "Deutsch", locale: "de-DE", tag: "de", dir: "ltr", og: "de_DE" },
  { codice: "es", nome: "Español", locale: "es-ES", tag: "es", dir: "ltr", og: "es_ES" },
  { codice: "fr", nome: "Français", locale: "fr-FR", tag: "fr", dir: "ltr", og: "fr_FR" },
  { codice: "pt", nome: "Português", locale: "pt-PT", tag: "pt", dir: "ltr", og: "pt_PT" },
  { codice: "ru", nome: "Русский", locale: "ru-RU", tag: "ru", dir: "ltr", og: "ru_RU" },
  { codice: "ar", nome: "العربية", locale: "ar-u-nu-latn", tag: "ar", dir: "rtl", og: "ar_AR" },
  { codice: "zh", nome: "中文", locale: "zh-CN", tag: "zh-CN", dir: "ltr", og: "zh_CN" },
];

export function eLingua(valore: unknown): valore is Lingua {
  return typeof valore === "string" && (CODICI_LINGUA as readonly string[]).includes(valore);
}

export function infoLingua(codice: Lingua): InfoLingua {
  return LINGUE.find((l) => l.codice === codice) ?? LINGUE[0]!;
}

/** Lingua dal primo pezzo dell'indirizzo; tutto ciò che non è un prefisso di lingua è italiano. */
export function linguaDaPercorso(percorso: string): Lingua {
  const primo = percorso.split("/")[1] ?? "";
  return eLingua(primo) && primo !== LINGUA_PREDEFINITA ? primo : LINGUA_PREDEFINITA;
}

/** Percorso senza il prefisso di lingua: `/en/furgoni` → `/furgoni`, `/en` → `/`. */
export function percorsoSenzaLingua(percorso: string): string {
  const parti = percorso.split("/");
  if (eLingua(parti[1])) {
    const resto = parti.slice(2).join("/");
    return `/${resto}`;
  }
  return percorso || "/";
}

/** Stessa pagina nella lingua indicata: italiano senza prefisso, le altre con `/<codice>`. */
export function percorsoInLingua(percorso: string, lingua: Lingua): string {
  const base = percorsoSenzaLingua(percorso.startsWith("/") ? percorso : `/${percorso}`);
  if (lingua === LINGUA_PREDEFINITA) return base;
  return base === "/" ? `/${lingua}` : `/${lingua}${base}`;
}

/** Parametro `{-$lang}` delle rotte: assente o non valido = italiano (le lingue non valide le ferma la rotta). */
export function linguaDaParametro(lang: string | undefined): Lingua {
  return eLingua(lang) ? lang : LINGUA_PREDEFINITA;
}

/**
 * (controllo di qualità del 16/12/2026, n. 1) Indirizzo da aprire al clic sul cambio lingua: stessa pagina nell'altra
 * lingua con gli stessi parametri (sede, date, auto, codici del link di gestione, parametri delle campagne). Si calcola
 * SOLO al clic: l'`href` scritto nella pagina resta il percorso pulito, così i codici personali (?t=, ?h=) non finiscono
 * nei collegamenti dell'HTML, nell'indirizzo canonico, negli hreflang o ai motori di ricerca.
 */
export function indirizzoInLingua(percorso: string, lingua: Lingua, cerca: string, frammento: string): string {
  const q = cerca && cerca !== "?" ? (cerca.startsWith("?") ? cerca : `?${cerca}`) : "";
  const h = frammento && frammento !== "#" ? (frammento.startsWith("#") ? frammento : `#${frammento}`) : "";
  return `${percorsoInLingua(percorso, lingua)}${q}${h}`;
}
