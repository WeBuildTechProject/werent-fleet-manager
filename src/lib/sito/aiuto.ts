/**
 * Centro aiuto (pacchetto P7, ANALISI-SITO §5.3): le 9 categorie e i 33 articoli della demo
 * (`WeRent-demo/sito/dati/dati.js`, «aiuto»), con i testi nelle 9 lingue in `src/i18n/sito/<lingua>.json`
 * (`sito.aiuto_c.*` categorie, `sito.aiuto_art.<articolo>.*` titoli e paragrafi).
 *
 * Regola del responsabile (14/12/2026): le regole commerciali le decide solo il gestionale. Nei testi non c'è nessun
 * numero commerciale: ore di cancellazione, penale minima, acconto, giorni del pagamento intero, età e cauzioni sono
 * segnaposto riempiti con `/config` (`valoriAiuto`). Se `/config` non dà il valore, il paragrafo ha una variante
 * «_senza» che rimanda al riepilogo della prenotazione o al banco. Gli articoli della demo che dicevano cose diverse
 * dal gestionale sono riscritti: elenco e motivi in docs/differenze-demo-gestionale.md («Centro aiuto»).
 * Il «{dc}» della demo («[da confermare]») non compare mai: quei punti sono riscritti in modo prudente.
 */
import type { WConfig } from "@/lib/werent-booking.functions";

import { euro } from "./formati";

export type IdCategoria =
  | "prenotazione"
  | "ritiro"
  | "pagamenti"
  | "documenti"
  | "protezioni"
  | "furgoni"
  | "mensile"
  | "aziende"
  | "account";

export type Categoria = { id: IdCategoria; icona: "cal" | "pin" | "carta" | "patente" | "scudo" | "volume" | "mese" | "palazzo" | "utente" };

/** Stesso ordine e stesse icone della demo. */
export const CATEGORIE: readonly Categoria[] = [
  { id: "prenotazione", icona: "cal" },
  { id: "ritiro", icona: "pin" },
  { id: "pagamenti", icona: "carta" },
  { id: "documenti", icona: "patente" },
  { id: "protezioni", icona: "scudo" },
  { id: "furgoni", icona: "volume" },
  { id: "mensile", icona: "mese" },
  { id: "aziende", icona: "palazzo" },
  { id: "account", icona: "utente" },
];

/** Valori delle regole del gestionale, già scritti nella lingua della pagina. */
export type Valori = {
  /** Ore prima del ritiro per cancellare senza penale (`rules.cancellationNoticeHours`). */
  ore?: number;
  /** Penale minima di cancellazione (`rules.cancellationMinPenaltyCents`), in euro. */
  penale?: string;
  /** Acconto online in percentuale (`rules.advancePct`). */
  acconto?: number;
  /** Ritiro entro questi giorni = si paga tutto subito (`rules.fullPaymentWithinDays`). */
  giorni?: number;
  /** Età del conducente (`rules.driverAgeMin`, `rules.driverAgeMax`). */
  min?: number;
  max?: number;
  /** Prima età non ammessa (`max` + 1): «86 anni compiuti sì, 87 no». */
  oltre?: number;
  /** Cauzione più bassa e più alta tra categorie e protezioni di `/config`, in euro. */
  minimo?: string;
  massimo?: string;
  /** Email della società (src/lib/company.ts), non è una regola commerciale. */
  email?: string;
};
type NomeValore = keyof Valori;

/** Una variante di paragrafo: si usa la prima variante che ha tutti i valori che chiede (e `quando`, se c'è). */
export type Variante = { k: string; richiede?: NomeValore[]; quando?: (v: Valori) => boolean };
export type Paragrafo = Variante | readonly Variante[];

export type Articolo = {
  id: string;
  cat: IdCategoria;
  /** Paragrafi: chiavi relative a `sito.aiuto_art.<id>.` */
  testo: readonly Paragrafo[];
  /** Parole per la ricerca (dati, non testi visibili): quelle della demo, in italiano e inglese. */
  parole: string;
  /** Pulsante sotto l'articolo: pagina del sito e chiave del testo. */
  azione?: { href: string; chiave: string };
};

const sempre = (k: string): Variante => ({ k });

export const ARTICOLI: readonly Articolo[] = [
  /* ---------------- prenotazione ---------------- */
  {
    id: "cancellazione",
    cat: "prenotazione",
    testo: [
      [{ k: "0", richiede: ["ore"] }, { k: "0_senza" }],
      [{ k: "1", richiede: ["penale"] }, { k: "1_senza" }],
      sempre("2"),
      sempre("3"),
      // (decisione del responsabile del 16/12/2026) Mancato ritiro: decide la sede, caso per caso. Nessuna promessa di rimborso.
      sempre("4"),
    ],
    parole: "cancellare annullare rimborso disdetta penale no show cancel refund",
    azione: { href: "/gestisci", chiave: "gestisci" },
  },
  {
    id: "modifica",
    cat: "prenotazione",
    testo: [sempre("0"), sempre("1")],
    parole: "cambiare date modifica spostare orario sede change dates",
    azione: { href: "/gestisci", chiave: "gestisci" },
  },
  {
    id: "categoria",
    cat: "prenotazione",
    testo: [sempre("0"), sempre("1")],
    parole: "modello categoria simile auto garantita model",
  },
  {
    id: "volo-ritardo",
    cat: "prenotazione",
    testo: [sempre("0"), sempre("1")],
    parole: "volo ritardo aereo tardi flight delay late",
  },
  /* ---------------- ritiro e riconsegna ---------------- */
  {
    id: "orari",
    cat: "ritiro",
    testo: [sempre("0"), sempre("1")],
    parole: "orari apertura chiusura notte fuori orario festivi hours open night ora",
    azione: { href: "/sedi", chiave: "m_sedi" },
  },
  {
    id: "dove-ritiro",
    cat: "ritiro",
    testo: [sempre("0"), sempre("1")],
    parole: "dove incontro navetta terminal uscita aeroporto indirizzo meeting point shuttle",
    azione: { href: "/sedi", chiave: "m_sedi" },
  },
  {
    id: "riconsegna-ritardo",
    cat: "ritiro",
    testo: [sempre("0"), sempre("1")],
    parole: "ritardo riconsegna anticipo late return early",
  },
  {
    id: "carburante",
    cat: "ritiro",
    testo: [sempre("0"), sempre("1")],
    parole: "carburante benzina pieno litro rifornimento fuel",
  },
  {
    id: "altra-sede",
    cat: "ritiro",
    testo: [sempre("0"), sempre("1")],
    parole: "solo andata one way altra sede riconsegna diversa",
  },
  {
    id: "checkin",
    cat: "ritiro",
    testo: [sempre("0"), sempre("1")],
    parole: "check-in checkin online prima ritiro veloce banco",
  },
  /* ---------------- pagamenti e cauzione ---------------- */
  {
    id: "cauzione",
    cat: "pagamenti",
    testo: [
      sempre("0"),
      [
        { k: "1", richiede: ["minimo", "massimo"], quando: (v) => v.minimo !== v.massimo },
        { k: "1_uno", richiede: ["minimo"] },
        { k: "1_senza" },
      ],
      sempre("2"),
    ],
    parole: "cauzione deposito blocco sblocco restituzione deposit",
  },
  {
    id: "carte",
    cat: "pagamenti",
    testo: [sempre("0"), sempre("2"), sempre("3"), sempre("4")],
    parole: "carta credito debito prepagata visa mastercard aziendale card american express amex",
  },
  {
    id: "pagamento",
    cat: "pagamenti",
    testo: [sempre("0"), [{ k: "1", richiede: ["giorni", "acconto"] }, { k: "1_senza" }], sempre("2")],
    parole: "pagare pagamento online acconto saldo ritiro banco pay deposit balance",
  },
  {
    id: "fattura",
    cat: "pagamenti",
    testo: [sempre("0")],
    parole: "fattura ricevuta partita iva invoice",
  },
  /* ---------------- documenti e conducenti ---------------- */
  {
    id: "documenti-ritiro",
    cat: "documenti",
    testo: [sempre("0"), sempre("1"), sempre("2"), sempre("3")],
    parole: "documenti patente passaporto identità ritiro serve documents licence dni",
  },
  {
    id: "eta",
    cat: "documenti",
    testo: [[{ k: "0", richiede: ["min", "max"] }, { k: "0_senza" }], sempre("1"), sempre("2")],
    parole: "età anni giovane neopatentato anziano supplemento young driver age",
  },
  {
    id: "conducente-aggiuntivo",
    cat: "documenti",
    testo: [sempre("0"), sempre("1")],
    parole: "conducente aggiuntivo secondo guidatore additional driver",
  },
  {
    id: "estero",
    cat: "documenti",
    testo: [sempre("0")],
    parole: "estero traghetto francia corsica abroad ferry",
  },
  /* ---------------- protezioni e danni ---------------- */
  {
    id: "protezioni",
    cat: "protezioni",
    testo: [sempre("0"), sempre("1"), sempre("2")],
    parole: "protezione kasko franchigia assicurazione copertura basic smart all inclusive insurance excess",
  },
  {
    id: "danni",
    cat: "protezioni",
    testo: [sempre("0"), sempre("1"), sempre("2"), { k: "3", richiede: ["email"] }],
    parole: "danno incidente sinistro graffio officina guasto damage accident",
    azione: { href: "/contatti", chiave: "m_contatti" },
  },
  {
    id: "assistenza-stradale",
    cat: "protezioni",
    testo: [sempre("0"), { k: "1", richiede: ["email"] }],
    parole: "assistenza stradale soccorso guasto batteria chiavi roadside",
  },
  {
    id: "accessori",
    cat: "protezioni",
    testo: [sempre("0"), sempre("1")],
    parole: "seggiolino rialzo bambino catene neve ombrellone extra child seat chains",
  },
  /* ---------------- furgoni ---------------- */
  {
    id: "furgoni-patente",
    cat: "furgoni",
    testo: [sempre("0"), sempre("1")],
    parole: "furgone trasloco patente b carico portata van",
    azione: { href: "/furgoni", chiave: "m_furgoni" },
  },
  {
    id: "minibus",
    cat: "furgoni",
    testo: [sempre("0"), sempre("1")],
    parole: "minibus posti pulmino gruppo",
    azione: { href: "/furgoni", chiave: "m_furgoni" },
  },
  /* ---------------- noleggio mensile ---------------- */
  {
    id: "mensile-come",
    cat: "mensile",
    testo: [sempre("0"), sempre("1")],
    parole: "mensile mese abbonamento lungo canone km preventivo monthly",
    azione: { href: "/mensile", chiave: "sito.comune.richiedi_preventivo" },
  },
  {
    id: "mensile-incluso",
    cat: "mensile",
    testo: [sempre("0")],
    parole: "incluso canone manutenzione gomme tagliando mensile included",
    azione: { href: "/mensile", chiave: "sito.comune.richiedi_preventivo" },
  },
  {
    id: "mensile-chiudere",
    cat: "mensile",
    testo: [sempre("0")],
    parole: "chiudere disdire mensile prima preavviso cancel monthly",
  },
  /* ---------------- aziende ---------------- */
  {
    id: "business-first",
    cat: "aziende",
    testo: [sempre("0"), sempre("1")],
    parole: "business aziende convenzione proposta company",
    azione: { href: "/aziende", chiave: "gruppiMenu.per_aziende" },
  },
  {
    id: "registra-azienda",
    cat: "aziende",
    testo: [sempre("0"), sempre("1")],
    parole: "registrare azienda iscrivere partita iva sdi pec register company",
    azione: { href: "/aziende", chiave: "gruppiMenu.per_aziende" },
  },
  {
    id: "fattura-elettronica",
    cat: "aziende",
    testo: [sempre("0")],
    parole: "fattura elettronica sdi pec aziende e-invoice",
  },
  /* ---------------- account e app ---------------- */
  {
    id: "account",
    cat: "account",
    testo: [sempre("0"), sempre("1")],
    parole: "account registrazione accedi login profilo password",
    azione: { href: "/gestisci", chiave: "gestisci" },
  },
  {
    id: "app",
    cat: "account",
    testo: [sempre("0"), sempre("1")],
    parole: "app telefono iphone android scaricare download",
    azione: { href: "/app", chiave: "m_app" },
  },
  {
    id: "first",
    cat: "account",
    testo: [sempre("0"), sempre("1")],
    parole: "first fedeltà programma punti livelli loyalty",
    azione: { href: "/first", chiave: "m_first" },
  },
];

/** «I più letti» (come nella demo) e i collegamenti rapidi sotto la ricerca. */
export const POPOLARI = ["cancellazione", "cauzione", "documenti-ritiro", "volo-ritardo", "danni", "mensile-come"] as const;
export const RAPIDI = ["cauzione", "cancellazione", "carburante", "pagamento"] as const;

export const chiaveTitolo = (id: string) => `sito.aiuto_art.${id}.titolo`;
export const chiaveCategoria = (id: IdCategoria) => `sito.aiuto_c.${id}`;

export function articolo(id: string): Articolo | undefined {
  return ARTICOLI.find((a) => a.id === id);
}
export function categoria(id: string): Categoria | undefined {
  return CATEGORIE.find((c) => c.id === id);
}
export function articoliDi(cat: IdCategoria): Articolo[] {
  return ARTICOLI.filter((a) => a.cat === cat);
}

/**
 * Regole del gestionale per i segnaposto, nella lingua della pagina. Un valore che `/config` non dà (o dà in un
 * formato inatteso) resta assente: il paragrafo usa la sua variante «_senza».
 */
export function valoriAiuto(config: WConfig | null, locale: string, email?: string): Valori {
  const v: Valori = {};
  if (email) v.email = email;
  if (!config) return v;
  const r = config.rules;
  const intero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0;
  if (intero(r?.cancellationNoticeHours) && r.cancellationNoticeHours > 0) v.ore = r.cancellationNoticeHours;
  if (intero(r?.cancellationMinPenaltyCents) && r.cancellationMinPenaltyCents > 0)
    v.penale = euro(r.cancellationMinPenaltyCents, locale);
  if (intero(r?.advancePct) && r.advancePct > 0 && r.advancePct < 100) v.acconto = r.advancePct;
  if (intero(r?.fullPaymentWithinDays) && r.fullPaymentWithinDays > 0) v.giorni = r.fullPaymentWithinDays;
  if (intero(r?.driverAgeMin) && intero(r?.driverAgeMax) && r.driverAgeMin > 0 && r.driverAgeMax >= r.driverAgeMin) {
    v.min = r.driverAgeMin;
    v.max = r.driverAgeMax;
    v.oltre = r.driverAgeMax + 1;
  }
  // Cauzioni: quella di ogni categoria (senza protezione) e quelle di ogni protezione per categoria.
  const cauzioni: number[] = [];
  for (const c of config.categories ?? []) if (intero(c.depositCents) && c.depositCents > 0) cauzioni.push(c.depositCents);
  for (const p of config.protections ?? [])
    for (const b of p.byCategory ?? []) if (intero(b.depositCents) && b.depositCents > 0) cauzioni.push(b.depositCents);
  if (cauzioni.length) {
    v.minimo = euro(Math.min(...cauzioni), locale);
    v.massimo = euro(Math.max(...cauzioni), locale);
  }
  return v;
}

/** Termine per cancellare senza penale già passato: stesso conto del gestionale (`cancellationTerms`, gratis se mancano almeno {ore} ore). */
export function annulloScaduto(v: Valori, ritiroIso: string, adesso: number): boolean {
  return typeof v.ore === "number" && new Date(ritiroIso).getTime() - adesso < v.ore * 3_600_000;
}

/**
 * (controllo di qualità del 16/12/2026, n. 3 e 4) Frasi da mostrare nel blocco Pagamento, sopra il bottone: regole di
 * annullo e carta per la cauzione. Sono i paragrafi già scritti per il centro aiuto, in 9 lingue, con i numeri delle
 * regole del gestionale. Senza le ore di annullo da `/config` le regole di annullo non si mostrano: la variante «_senza»
 * rimanda proprio al riepilogo e non avrebbe senso qui.
 *
 * (prova da cliente del 16/12/2026, n. 2) `scaduto`: chi prenota a ridosso del ritiro leggeva «puoi cancellare senza penale» e
 * annullando pagava la penale. Se il termine è già passato si dice prima di pagare.
 */
export function frasiPrimaDiPagare(v: Valori, conCauzione: boolean, scaduto = false): string[] {
  const out: string[] = [];
  if (v.ore !== undefined && scaduto) {
    out.push("sito.prenota.annullo_scaduto");
    out.push(v.penale !== undefined ? "sito.prenota.annullo_scaduto_penale" : "sito.prenota.annullo_scaduto_penale_senza");
  } else if (v.ore !== undefined) {
    out.push("sito.aiuto_art.cancellazione.0");
    out.push(v.penale !== undefined ? "sito.aiuto_art.cancellazione.1" : "sito.aiuto_art.cancellazione.1_senza");
  }
  if (conCauzione) out.push("sito.aiuto_art.carte.3");
  return out;
}

/**
 * (controllo di qualità del 16/12/2026, n. 5) Età ammessa e possibile supplemento, sopra l'elenco delle auto: la data di
 * nascita si chiede solo all'ultimo passo e il totale lì può salire. Paragrafi del centro aiuto, con l'età del gestionale.
 */
export function frasiEta(v: Valori): string[] {
  return [
    v.min !== undefined && v.max !== undefined ? "sito.aiuto_art.eta.0" : "sito.aiuto_art.eta.0_senza",
    "sito.aiuto_art.eta.1",
  ];
}

/** Chiave del paragrafo da mostrare (relativa all'articolo) con i valori che servono. */
export function sceltaParagrafo(p: Paragrafo, v: Valori): Variante {
  const varianti: readonly Variante[] = Array.isArray(p) ? p : [p as Variante];
  for (const x of varianti) {
    const ok = (x.richiede ?? []).every((n) => v[n] !== undefined && v[n] !== "");
    if (ok && (!x.quando || x.quando(v))) return x;
  }
  // Nessuna variante possibile (non dovrebbe succedere: l'ultima è sempre senza valori).
  return varianti[varianti.length - 1]!;
}

/** Testi dei paragrafi di un articolo già riempiti; i paragrafi vuoti (testo mancante) si saltano. */
/** Valori per i segnaposto dei testi, senza quelli assenti. */
export function valoriTesto(v: Valori): Record<string, string | number> {
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) as Record<string, string | number>;
}

export function paragrafi(a: Articolo, v: Valori, t: (k: string, valori?: Record<string, string | number>) => string): string[] {
  const valori = valoriTesto(v);
  return a.testo.map((p) => t(`sito.aiuto_art.${a.id}.${sceltaParagrafo(p, v).k}`, valori)).filter(Boolean);
}

/** Tutte le chiavi di paragrafo (con le varianti) dell'insieme degli articoli: per le prove e il controllo delle lingue. */
export function tutteLeChiavi(): string[] {
  const out: string[] = [];
  for (const c of CATEGORIE) out.push(chiaveCategoria(c.id));
  for (const a of ARTICOLI) {
    out.push(chiaveTitolo(a.id));
    for (const p of a.testo) for (const x of Array.isArray(p) ? p : [p as Variante]) out.push(`sito.aiuto_art.${a.id}.${x.k}`);
  }
  return out;
}

/* ------------------------------------------------------------------ ricerca mentre si scrive */

/**
 * Normalizzazione della ricerca (come la demo, R4 N1/N2 del 13/12): senza maiuscole, accenti e segni; in arabo senza
 * vocali brevi e con le varianti di hamza, ة e ى; il cinese senza spazi si confronta per contenimento.
 */
export function norm(s: string): string {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ًͯ-ٰٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}\s]/gu, " ");
}
const CJK = /[぀-ヿ㐀-鿿]/;

/**
 * Sinonimi della ricerca per lingua (dalla demo, gruppo I-11 del 14/12): le parole che i clienti scrivono davvero e
 * che il testo può non usare. Una parola di un gruppo vale come tutte le parole del gruppo, in tutte le lingue.
 */
const SINONIMI: string[][] = [
  { it: "cauzione deposito garanzia", en: "deposit hold security", de: "kaution sicherheitsleistung depot kreditkarte", es: "fianza deposito garantia", fr: "caution depot garantie empreinte", pt: "caucao deposito garantia cativacao", ru: "залог депозит", ar: "وديعه الوديعه تامين ضمان", zh: "押金 保证金 预授权 冻结" },
  { it: "cancellare cancellazione annullare disdetta", en: "cancel cancellation refund", de: "stornieren stornierung storno ruckerstattung erstattung", es: "cancelar cancelacion anular reembolso", fr: "annuler annulation remboursement rembourser", pt: "cancelar cancelamento reembolso", ru: "отмена отменить возврат вернуть денег деньги возмещение", ar: "الغاء", zh: "取消 退款" },
  { it: "carburante benzina pieno", en: "fuel petrol", de: "kraftstoff tanken benzin", es: "combustible gasolina", fr: "carburant essence", pt: "combustivel gasolina", ru: "топливо бензин", ar: "وقود بنزين", zh: "燃油 汽油 加油" },
  { it: "danni danno incidente sinistro graffio", en: "damage accident scratch", de: "schaden unfall kratzer", es: "danos accidente siniestro aranazo golpe", fr: "dommages degats accident sinistre rayure", pt: "danos acidente sinistro risco riscado", ru: "повреждение повреждения ущерб авария дтп", ar: "ضرر اضرار حادث", zh: "损坏 事故 划痕 损伤" },
  { it: "documenti patente", en: "documents licence license", de: "dokumente fuhrerschein", es: "documentos carnet permiso", fr: "documents permis", pt: "documentos", ru: "документы права", ar: "وثائق رخصه مستندات", zh: "证件 驾照 驾驶证 文件" },
  { it: "franchigia", en: "excess deductible", de: "selbstbeteiligung selbstbehalt", es: "franquicia", fr: "franchise", pt: "franquia", ru: "франшиза" },
  { it: "volo ritardo", en: "flight delay", de: "flug verspatung", es: "vuelo retraso", fr: "retard", pt: "voo atraso", ru: "рейс задержка", ar: "رحله تاخير", zh: "航班 延误" },
].map((g) => [
  ...new Set(
    Object.values(g)
      .join(" ")
      .split(/\s+/)
      .map(norm)
      .map((x) => x.trim())
      .filter((x) => x.length > 1),
  ),
]);

function simile(w: string, k: string): boolean {
  return w === k || (k.length >= 4 && w.length >= 4 && (k.startsWith(w) || w.startsWith(k))) || (CJK.test(k) && w.includes(k));
}
function alternative(w: string): string[] {
  const alt = [w];
  for (const g of SINONIMI) if (g.some((k) => simile(w, k))) for (const k of g) if (!alt.includes(k)) alt.push(k);
  return alt;
}

/** Parole della ricerca: in cinese (niente spazi) anche i singoli pezzi di due caratteri. */
function paroleDi(q: string): string[] {
  const base = norm(q)
    .split(/\s+/)
    .filter((w) => w.length > 1 || CJK.test(w));
  return base;
}

/** Testo già risolto di un articolo, per la ricerca e gli estratti. */
export type VoceIndice = { id: string; titolo: string; corpo: string; categoria: string; parole: string };

/** Articoli che contengono tutte le parole cercate (o un loro sinonimo): prima quelli con le parole nel titolo. */
export function cerca(indice: readonly VoceIndice[], q: string): VoceIndice[] {
  const parole = paroleDi(q);
  if (!parole.length) return [];
  const risultati: { x: VoceIndice; punti: number }[] = [];
  for (const x of indice) {
    const titolo = norm(x.titolo);
    const corpo = norm(`${x.corpo} ${x.parole} ${x.categoria}`);
    let punti = 0;
    let ok = true;
    for (const w of parole) {
      const alt = alternative(w);
      if (alt.some((a) => titolo.includes(a))) punti += 3;
      else if (alt.some((a) => corpo.includes(a))) punti += 1;
      else {
        ok = false;
        break;
      }
    }
    if (ok) risultati.push({ x, punti });
  }
  return risultati.sort((a, b) => b.punti - a.punti).map((r) => r.x);
}

/** Pezzo del testo intorno alla prima parola cercata (150 caratteri). */
export function estratto(testo: string, q: string): string {
  const n = norm(testo);
  const w = paroleDi(q).find((p) => n.includes(p));
  let i = w ? n.indexOf(w) : 0;
  i = Math.max(0, i - 50);
  return (i > 0 ? "…" : "") + testo.slice(i, i + 150) + (testo.length > i + 150 ? "…" : "");
}
