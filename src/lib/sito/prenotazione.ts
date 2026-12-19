/**
 * Funzioni pure del percorso di prenotazione del sito nuovo (pacchetto P5, 14/12/2026): stato della ricerca negli
 * indirizzi, orari delle sedi, stagione, foto delle categorie, codici d'errore del gestionale → testi del sito.
 * Nessun numero commerciale qui dentro: prezzi, preavviso, stagioni e regole arrivano sempre dal gestionale
 * (`/config`, `/search`, `/quote` — decisione del responsabile del 14/12/2026, «vale il gestionale»).
 */
import { z } from "zod";
import type { Lingua } from "@/i18n/lingue";

import type { WBranch, WCategory, WConfig, WExtra, WOrario, WSearchRow, WProtection } from "@/lib/werent-booking.functions";

/* ------------------------------------------------------------------ stato della ricerca nell'indirizzo */

export const PASSI = ["auto", "protezione", "extra", "dati"] as const;

/** Lingua del percorso in sessionStorage, per l'esito: l'indirizzo di ritorno del gestionale non ha la lingua. */
export const CHIAVE_LINGUA_ESITO = "werent.lingua";
export type Passo = (typeof PASSI)[number];

// Solo giorni che esistono: «2027-02-31» in un indirizzo scritto a mano diventerebbe il 3 marzo senza dirlo (15/12/2026).
const data = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const g = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(g.getTime()) && g.toISOString().slice(0, 10) === v;
  });
const ora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const codiceSede = z.string().regex(/^[A-Za-z0-9_-]{1,12}$/);
const uuid = z.string().uuid();

/**
 * Parametri del percorso (`/prenota/<passo>?da=CAG&dal=2027-03-01&oraDal=10:00&al=…`): leggibili, si possono
 * condividere e reggono il tasto Indietro. Solo dati del viaggio e scelte, mai dati personali.
 */
export const schemaRicerca = z.object({
  da: codiceSede.optional().catch(undefined),
  a: codiceSede.optional().catch(undefined),
  dal: data.optional().catch(undefined),
  oraDal: ora.optional().catch(undefined),
  al: data.optional().catch(undefined),
  oraAl: ora.optional().catch(undefined),
  tipo: z.enum(["auto", "furgone"]).optional().catch(undefined),
  cat: uuid.optional().catch(undefined),
  prot: uuid.optional().catch(undefined),
  /** Extra scelti: «<id>:<quantità>» separati da virgole. */
  extra: z
    .string()
    .regex(/^[0-9a-f-]{36}:\d(,[0-9a-f-]{36}:\d)*$/i)
    .max(800)
    .optional()
    .catch(undefined),
  codice: z.string().trim().max(40).optional().catch(undefined),
  /** (gestionale 1.0.285) «Paga tutto ora» scelto: vale solo se il gestionale ha lo sconto acceso. */
  paga: z.enum(["ora"]).optional().catch(undefined),
  /** (18/12/2026, come il modello) Età dichiarata nella ricerca: la fascia con supplemento. Assente = fascia senza supplemento. */
  eta: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().min(0).max(120).optional()).catch(undefined),
});
export type Ricerca = z.infer<typeof schemaRicerca>;

export function leggiRicerca(s: Record<string, unknown>): Ricerca {
  const r = schemaRicerca.parse(s);
  // Si tengono solo i campi presenti: indirizzi corti e senza «undefined».
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && v !== "")) as Ricerca;
}

/**
 * (18/12/2026, A4) La ricerca scritta nell'indirizzo di una pagina di arrivo: i nomi nuovi e, se mancano, quelli del
 * sito di prima che gli annunci usano ancora (`from`, `date_from`…).
 */
export function ricercaDaIndirizzo(search: string): Ricerca {
  const p = new URLSearchParams(search);
  const s: Record<string, string> = Object.fromEntries(p);
  for (const coppia of "da:from a:to dal:date_from oraDal:time_from al:date_to oraAl:time_to codice:promo".split(" ")) {
    const [nuovo, vecchio] = coppia.split(":") as [string, string];
    if (!p.has(nuovo) && p.has(vecchio)) s[nuovo] = p.get(vecchio)!;
  }
  return leggiRicerca(s);
}

export function extraDaTesto(testo: string | undefined): { extraId: string; quantity: number }[] {
  if (!testo) return [];
  return testo
    .split(",")
    .map((p) => p.split(":"))
    .map(([extraId, q]) => ({ extraId: extraId!, quantity: Math.min(5, Math.max(0, Number(q) || 0)) }))
    .filter((e) => e.quantity > 0);
}
export function extraInTesto(extra: { extraId: string; quantity: number }[]): string | undefined {
  const v = extra.filter((e) => e.quantity > 0).map((e) => `${e.extraId}:${e.quantity}`);
  return v.length ? v.join(",") : undefined;
}

/** Viaggio completo (sedi conosciute dal gestionale e date) oppure null: senza, si torna alla ricerca. */
export function viaggioDa(r: Ricerca, config: WConfig | null) {
  if (!config || !r.da || !r.dal || !r.al) return null;
  const ritiro = sedePerCodice(config, r.da);
  const riconsegna = sedePerCodice(config, r.a ?? r.da);
  if (!ritiro || !riconsegna) return null;
  return {
    ritiro,
    riconsegna,
    trip: {
      pickupBranchId: ritiro.id,
      returnBranchId: riconsegna.id,
      dateFrom: r.dal,
      timeFrom: r.oraDal ?? "10:00",
      dateTo: r.al,
      timeTo: r.oraAl ?? "10:00",
      // Solo un'età che il gestionale ammette e che sta in una fascia con supplemento: il resto è come non averla scritta.
      ...(fasceEta(config).some((f) => f.valore != null && f.valore === r.eta) ? { driverAge: r.eta as number } : {}),
    },
  };
}

export function sedePerCodice(config: WConfig, codice: string): WBranch | null {
  const c = codice.toUpperCase();
  return config.branches.find((b) => b.code.toUpperCase() === c) ?? null;
}

/* ------------------------------------------------------------------ date e orari */

/** Giorno della settimana del gestionale: 1 = lunedì … 7 = domenica. */
export function giornoSettimana(isoData: string): number {
  const [y, m, d] = isoData.split("-").map(Number) as [number, number, number];
  const g = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return g === 0 ? 7 : g;
}

export function giorniTra(dal: string, al: string): number {
  const a = Date.parse(`${dal}T00:00:00Z`);
  const b = Date.parse(`${al}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function aggiungiGiorni(isoData: string, n: number): string {
  const t = Date.parse(`${isoData}T00:00:00Z`) + n * 86_400_000;
  if (Number.isNaN(t)) return isoData; // campo della data svuotato a mano: resta com'è, la pagina non si rompe
  return new Date(t).toISOString().slice(0, 10);
}

/** Data di oggi a Roma (le sedi sono in Italia). */
export function oggiRoma(adesso = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(adesso);
}

const minuti = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return h * 60 + m;
};
const hhmm = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/**
 * Orari da proporre per un giorno, ogni 15 minuti, secondo gli orari della sede letti da `/config` (ritiro o
 * riconsegna). Le fasce che passano la mezzanotte (es. 07:00–01:30) valgono anche per le prime ore del giorno dopo.
 * Senza orari conosciuti, o se la sede fa il servizio fuori orario, si propone tutto il giorno: il controllo vero è
 * del gestionale (che aggiunge da solo la riga del fuori orario).
 */
export function orariDelGiorno(
  sede: Pick<WBranch, "afterHoursAvailable" | "closedDays" | "specialDays"> & { orari?: WOrario[] | undefined },
  isoData: string,
): string[] {
  const tutti = Array.from({ length: 96 }, (_, i) => hhmm(i * 15));
  if (sede.closedDays?.includes(isoData)) return sede.afterHoursAvailable ? tutti : [];
  if (sede.afterHoursAvailable) return tutti;
  const speciale = sede.specialDays?.find((d) => d.day === isoData);
  const fasce: { da: number; a: number }[] = [];
  const g = giornoSettimana(isoData);
  const ieri = g === 1 ? 7 : g - 1;
  if (speciale) fasce.push(fascia(speciale.opensAt, speciale.closesAt));
  else
    for (const o of sede.orari ?? []) {
      if (o.weekday === g) fasce.push(fascia(o.opensAt, o.closesAt));
      // Fascia di ieri che finisce dopo la mezzanotte: vale fino alla sua chiusura.
      if (o.weekday === ieri && minuti(o.closesAt) < minuti(o.opensAt)) fasce.push({ da: 0, a: minuti(o.closesAt) });
    }
  if (!sede.orari?.length && !speciale) return tutti;
  return tutti.filter((t) => fasce.some((f) => minuti(t) >= f.da && minuti(t) <= f.a));
}
function fascia(apre: string, chiude: string) {
  const a = minuti(apre);
  const c = minuti(chiude);
  // Chiude dopo mezzanotte: per questo giorno vale fino alle 23:45.
  return c < a ? { da: a, a: 24 * 60 - 1 } : { da: a, a: c };
}

/**
 * (controllo di qualità del 16/12/2026, n. 10) Nelle sedi con il servizio fuori orario il menu propone tutte le 24 ore:
 * qui si dividono le ore di apertura da quelle fuori orario, così il cliente sa quali costano di più prima del
 * preventivo. null = un elenco solo (sede senza fuori orario, o senza orari scritti: lì decide il gestionale).
 */
export function orariDivisi(
  sede: Pick<WBranch, "afterHoursAvailable" | "closedDays" | "specialDays" | "pickupHours" | "returnHours">,
  isoData: string,
  parte: "pickup" | "return",
): { normali: string[]; fuori: string[] } | null {
  if (!sede.afterHoursAvailable) return null;
  // (revisione del 16/12/2026, B1) Riconsegna in un giorno di chiusura: il gestionale la accetta senza il servizio fuori
  // orario e senza supplemento (`branchTimeCheck` dà outside null, packages/api/src/services/pricing.ts): un elenco solo.
  if (parte === "return" && sede.closedDays?.includes(isoData)) return null;
  const orari = parte === "pickup" ? sede.pickupHours : sede.returnHours;
  if (!orari?.length && !sede.specialDays?.some((d) => d.day === isoData)) return null;
  const tutti = orariDelGiorno({ ...sede, orari }, isoData);
  const normali = sede.closedDays?.includes(isoData) ? [] : orariDelGiorno({ ...sede, afterHoursAvailable: false, orari }, isoData);
  const aperte = new Set(normali);
  return { normali, fuori: tutti.filter((o) => !aperte.has(o)) };
}

/** La data cade nella stagione della sede («MM-GG»)? Senza stagione la sede è aperta tutto l'anno. */
export function inStagione(sede: Pick<WBranch, "seasonStart" | "seasonEnd">, isoData: string): boolean {
  if (!sede.seasonStart || !sede.seasonEnd) return true;
  const md = isoData.slice(5);
  return sede.seasonStart <= sede.seasonEnd
    ? md >= sede.seasonStart && md <= sede.seasonEnd
    : md >= sede.seasonStart || md <= sede.seasonEnd;
}

/** «06-01» → «1 giugno» nella lingua della pagina. */
export function giornoDellAnno(md: string, locale: string): string {
  const [m, d] = md.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2027, m - 1, d)),
  );
}

/* ------------------------------------------------------------------ controlli della ricerca (prima del gestionale) */

export type ProblemaRicerca =
  | { codice: "sede" }
  | { codice: "sede_riconsegna" }
  | { codice: "date" }
  | { codice: "ordine" }
  | { codice: "preavviso"; ore: number }
  | { codice: "stagione"; sede: WBranch }
  | { codice: "chiusa"; parte: "pickup" | "return" };

/**
 * (controllo di qualità del 16/12/2026, n. 9) Quel giorno il gestionale rifiuta di sicuro il ritiro o la riconsegna in
 * quella sede: il menu delle ore restava pieno e l'errore arrivava solo nella pagina delle auto. Come il gestionale
 * (`branchTimeCheck` e `computeQuote`, packages/api/src/services/pricing.ts): giorno di chiusura = ritiro rifiutato anche
 * con il fuori orario, riconsegna ammessa (solo un avviso all'ufficio); giorno senza orari e senza fuori orario =
 * rifiutati tutti e due.
 */
export function chiusaQuelGiorno(sede: WBranch, isoData: string, parte: "pickup" | "return"): boolean {
  if (sede.closedDays?.includes(isoData)) return parte === "pickup";
  return orariDelGiorno({ ...sede, orari: parte === "pickup" ? sede.pickupHours : sede.returnHours }, isoData).length === 0;
}

/**
 * Controlli semplici nel browser, con le regole di `/config`: evitano una richiesta che il gestionale rifiuterebbe.
 * Il controllo vero resta nel gestionale (stessi codici: too_soon, branch_closed_season, invalid_period).
 */
export function controllaRicerca(
  r: Ricerca,
  config: WConfig,
  adesso: number = Date.now(),
  inIso: (data: string, ora: string) => string,
  /** Casella «Riconsegna in un'altra sede» spuntata nel modulo. */
  altraSede = false,
): ProblemaRicerca | null {
  const ritiro = r.da ? sedePerCodice(config, r.da) : null;
  if (!ritiro) return { codice: "sede" };
  // (controllo di qualità del 16/12/2026, n. 2) Casella spuntata e sede di riconsegna non scelta: prima la ricerca
  // partiva con la riconsegna nella sede di ritiro, e il cliente poteva pagare un viaggio diverso da quello voluto.
  if (altraSede && !r.a) return { codice: "sede_riconsegna" };
  const riconsegna = r.a ? sedePerCodice(config, r.a) : ritiro;
  if (!riconsegna) return { codice: "sede" };
  if (!r.dal || !r.al) return { codice: "date" };
  const inizio = Date.parse(inIso(r.dal, r.oraDal ?? "10:00"));
  const fine = Date.parse(inIso(r.al, r.oraAl ?? "10:00"));
  if (!(fine > inizio)) return { codice: "ordine" };
  const ore = Math.max(0, Math.floor(config.rules.minLeadHours));
  if (inizio < adesso + ore * 3_600_000) return { codice: "preavviso", ore };
  if (!inStagione(ritiro, r.dal)) return { codice: "stagione", sede: ritiro };
  if (!inStagione(riconsegna, r.al)) return { codice: "stagione", sede: riconsegna };
  if (chiusaQuelGiorno(ritiro, r.dal, "pickup")) return { codice: "chiusa", parte: "pickup" };
  if (chiusaQuelGiorno(riconsegna, r.al, "return")) return { codice: "chiusa", parte: "return" };
  return null;
}

/* ------------------------------------------------------------------ categorie e foto */

/**
 * Foto in studio (create con IA nella demo, finché non ci sono quelle vere) per codice di categoria del gestionale.
 * Viste di fianco: nessun marchio riconoscibile alla misura delle schede. Le categorie nuove prendono la foto di
 * ripiego (auto o furgone) finché qualcuno non sceglie la loro.
 */
const FOTO_CATEGORIA: Record<string, string> = {
  ECONOMY: "mese-panda",
  ECONOMY_ELITE: "mese-aygo",
  COMPATTE: "mese-c3",
  FAM_MAN: "mese-junior",
  FAM_AUT: "mese-avenger",
  SUV_SPORT: "mese-x4",
  MINIBUS_9: "mese-spacetourer",
  FURGONE_L2: "mese-ducato",
  FURGONE_COMPATTO: "mese-ducato",
  CASSONE: "mese-cassone",
};
/**
 * (controllo di qualità del 16/12/2026, n. 26) Foto solo per una categoria della tabella, o null. Per la pagina della
 * prenotazione: il gestionale lì non dice se la categoria è un furgone, e la foto di ripiego di un'auto su un furgone
 * nuovo sarebbe sbagliata. Meglio nessuna foto.
 */
export function fotoCategoriaNota(code: string): string | null {
  return FOTO_CATEGORIA[code.toUpperCase()] ?? null;
}
export function fotoCategoria(c: Pick<WCategory, "code" | "isCommercial">): string {
  return FOTO_CATEGORIA[c.code.toUpperCase()] ?? (c.isCommercial ? "mese-ducato" : "mese-c3");
}

/** Categorie da mostrare per il tipo scelto: furgoni = categorie commerciali (minibus compreso tra le auto). */
export function perTipo<T extends Pick<WCategory, "isCommercial">>(cats: T[], tipo: "auto" | "furgone"): T[] {
  return cats.filter((c) => (tipo === "furgone" ? c.isCommercial : !c.isCommercial));
}

/* ------------------------------------------------------------------ errori del gestionale */

/**
 * Codici d'errore che hanno un testo proprio nelle 9 lingue (`sito.errori.<codice>`). Gli altri usano il testo
 * generico; in italiano si mostra il messaggio del gestionale, che è già scritto per il cliente.
 */
export const ERRORI_CON_TESTO = [
  "link_expired",
  "too_soon",
  "too_far",
  "branch_closed_season",
  "invalid_period",
  "invalid_branch",
  "driver_age",
  "not_available",
  "price_unavailable",
  "booking_refused",
  "too_many_holds",
  "online_bookings_off",
  "live_payments_off",
  "payments_unavailable",
  "turnstile_failed",
  "sandbox_live_payments",
  "invalid_coupon",
  "coupon_customer_limit",
  "too_many_requests",
  "antispam",
  "not_configured",
  "unreachable",
  // (controllo di qualità del 16/12/2026, n. 6) Accesso all'anteprima scaduto: ha già il suo testo nelle 9 lingue.
  "anteprima_scaduta",
  "invalid_category",
  // (gestionale 1.0.271) Online si prenota solo con una protezione compilata e confermata.
  "invalid_insurance",
  "protection_required",
  "hold_expired",
  "driver_age_category",
  "branch_closed_day",
  "after_hours_not_available",
  "after_hours_slot",
  "one_way_not_allowed",
  // (gestionale 1.0.264) Richiesta di cambio date.
  "no_change",
  "idempotency_mismatch",
  "change_not_possible",
  "site_test_change",
  "too_many_attempts",
] as const;

/* ------------------------------------------------------------------ annullo */

/**
 * (gestionale 1.0.269) Perché la prenotazione non si annulla online: chiave del testo, o null se non c'è niente da dire
 * (annullo possibile, gestionale più vecchio senza `reason`, prenotazione da pagare o già finita).
 */
export function percheNonAnnulla(motivo: string | null | undefined, stato: string): string | null {
  if (!motivo || ["in_attesa_pagamento", "annullata", "chiusa", "no_show"].includes(stato)) return null;
  return `sito.gestisci.no_annullo.${["iniziata", "consegnata", "broker"].includes(motivo) ? motivo : "stato"}`;
}

/* ------------------------------------------------------------------ franchigia */

/**
 * Testo della franchigia scritto per il cliente, o null (si dice in sede). Il campo è lo stesso di prima, ma fino alla
 * 1.0.270 conteneva la nota interna del tariffario («fascia 2»), che il cliente non deve vedere (decisione del
 * responsabile del 16/12/2026): la 1.0.271 si riconosce da `damageVehicleValue`, che prima non c'era.
 * (17/12/2026) Nelle lingue che l'ufficio non ha scritto il gestionale manda il testo inglese: se è esattamente «up to the
 * value of the vehicle» si mostra tradotto. Ogni altro testo resta com'è: gli importi li scrive solo l'ufficio.
 */
export function franchigiaPerCliente(
  p: Pick<WProtection, "deductibleNote" | "byCategory">,
  lingua: Lingua,
  t: (chiave: string) => string,
): string | null {
  if (!p.byCategory?.some((c) => typeof c.damageVehicleValue === "boolean")) return null;
  const testo = p.deductibleNote?.trim() || null;
  if (!testo || lingua === "it" || lingua === "en") return testo;
  const confronto = testo.toLowerCase().replace(/\s+/g, " ").replace(/ ?\.$/, "");
  return confronto === "up to the value of the vehicle" ? t("sito.riga.franchigia_valore") || testo : testo;
}

/* ------------------------------------------------------------------ extra */

/**
 * Limiti del prezzo di un extra a giorno, da dire accanto al prezzo: senza, «7 € al giorno» e un totale diverso da 7 € per i
 * giorni sembrano un errore. I conti li fa sempre il gestionale.
 */
export function limitiExtra(x: Pick<WExtra, "pricing" | "maxPerRentalCents" | "minChargeDays" | "maxChargeDays">): { chiave: string; giorni?: number; centesimi?: number }[] {
  if (x.pricing !== "giorno") return [];
  const min = x.minChargeDays ?? 0;
  const max = x.maxChargeDays ?? 0;
  return [
    ...(min > 1 ? [{ chiave: "sito.prenota.extra_min", giorni: min }] : []),
    ...(max > 0 ? [{ chiave: "sito.prenota.extra_max", giorni: max }] : []),
    ...((x.maxPerRentalCents ?? 0) > 0 ? [{ chiave: "sito.prenota.extra_tetto", centesimi: x.maxPerRentalCents! }] : []),
  ];
}

/**
 * Quantità massima per extra: dal gestionale (`maxQuantity`, 1.0.257), mai oltre 5 (il massimo che l'API accetta).
 * Se un gestionale più vecchio non la manda, 5 come prima.
 */
export const MAX_EXTRA = 5;
export function massimoExtra(x: { maxQuantity?: number }): number {
  const m = typeof x.maxQuantity === "number" && Number.isFinite(x.maxQuantity) ? Math.floor(x.maxQuantity) : MAX_EXTRA;
  return Math.max(1, Math.min(MAX_EXTRA, m));
}

export function chiaveErrore(codice: string): string {
  return (ERRORI_CON_TESTO as readonly string[]).includes(codice) ? `sito.errori.${codice}` : "sito.errori.generico";
}

/** Prenotazione di prova del sito (anteprima): codice PROVA-… (API-SITO §3bis). */
export function eCodiceProva(codice: string | null | undefined): boolean {
  return typeof codice === "string" && /^PROVA-/i.test(codice);
}

/* ------------------------------------------------------------------ indirizzi delle sedi */

/** Indirizzo della pagina di una sede: dal nome che dà il gestionale («Cagliari Elmas Aeroporto» → cagliari-elmas-aeroporto). */
export function slugSede(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Numero per i link wa.me: solo cifre, con il prefisso internazionale (italiano se manca). */
export function numeroWhatsapp(telefono: string): string | null {
  let n = telefono.replace(/[^\d+]/g, "");
  if (n.startsWith("+")) n = n.slice(1);
  else if (n.startsWith("00")) n = n.slice(2);
  else if (n.length > 0) n = `39${n}`;
  return /^\d{8,15}$/.test(n) ? n : null;
}

export function hrefTelefono(telefono: string): string {
  return `tel:${telefono.replace(/[^\d+]/g, "")}`;
}

/* ------------------------------------------------------------------ motivo di un'auto non disponibile */

/** Codici di `/search` (API-SITO, «Perché una categoria non è disponibile») con un testo senza valori da riempire. */
const MOTIVI_SENZA_VALORI = ["not_available", "price_unavailable", "branch_closed_season", "branch_closed_day", "after_hours_not_available", "after_hours_slot", "one_way_not_allowed"];

/**
 * (revisione del 15/12/2026) Testo di un'auto che in quella ricerca non si può prenotare. Dalla 1.0.267 vale il codice
 * `reasonCode`, con il numero in `reasonValue`. Prima c'è solo `reason`, una frase italiana («Età minima 23 anni»): si
 * riconoscono quelle del gestionale, le altre diventano un «Non disponibile» senza dire perché (mai «esaurita» se il
 * motivo è un altro). Un codice che non si conosce vuol dire «contattaci», come chiede il contratto.
 */
/**
 * Prezzo di un extra per la categoria scelta: le categorie della seconda fascia pagano `priceTier2Cents`, se c'è. È lo
 * stesso prezzo che il gestionale mette nel preventivo (pricing.ts).
 */
export function prezzoExtra(x: Pick<WExtra, "priceCents" | "priceTier2Cents">, categoria: Pick<WCategory, "protectionTier"> | null): number {
  return categoria?.protectionTier === 2 ? (x.priceTier2Cents ?? x.priceCents) : x.priceCents;
}

/**
 * Icona di un extra dal suo codice. (prova da cliente del 16/12/2026, n. 7) «INFORTUNI_CONDUCENTE_E_PASSEGGERI» contiene sia «SEGG»
 * sia «COND»: aveva il seggiolino. Seggiolino e conducente si riconoscono dall'inizio del codice.
 */
export function iconaExtra(codice: string): "seggiolino" | "patente" | "neve" | "piu" {
  if (/^SEGGIOLIN/i.test(codice)) return "seggiolino";
  if (/^(CONDUCENTE|GUIDATORE)|DRIV/i.test(codice)) return "patente";
  return /NEVE|CATEN|SNOW/i.test(codice) ? "neve" : "piu";
}

/** Modelli di esempio senza «o similare»: lo staff lo scrive in italiano nel gestionale, la pagina lo dice nella sua lingua. */
export function nomeModelli(modelli: string | null | undefined, simile: string): string | null {
  const m = modelli?.trim().replace(/\s+(?:o|or)\s+simil(?:e|i|are|ari|ar)\.?$/i, "");
  return m ? `${m} ${simile}`.trim() : null;
}

/** Motivi che riguardano le date e la sede, non la singola auto: valgono per tutto l'elenco. */
const MOTIVI_DEL_VIAGGIO = ["branch_closed_day", "branch_closed_season", "after_hours_not_available", "after_hours_slot"];

/**
 * Nessuna auto disponibile: il motivo da dire al posto di «prova con date vicine», se è uno solo (sede chiusa, fuori orario,
 * durata minima). Tutte esaurite, o motivi diversi da un'auto all'altra: null, resta il testo generale.
 */
export function motivoComune(righe: readonly Pick<WSearchRow, "reason" | "reasonCode" | "reasonValue" | "reasonLeg">[]): { chiave: string; valori?: Record<string, number> } | null {
  const viaggio = righe.find((x) => MOTIVI_DEL_VIAGGIO.includes(x.reasonCode ?? ""));
  if (viaggio) return motivoNonDisponibile(viaggio);
  const motivi = righe.map((x) => motivoNonDisponibile(x));
  const primo = motivi[0];
  if (!primo || primo.chiave === "sito.errori.not_available" || primo.chiave === "sito.motivo.non_disponibile") return null;
  return motivi.every((m) => m.chiave === primo.chiave && m.valori?.["n"] === primo.valori?.["n"]) ? primo : null;
}

/**
 * Chi torna indietro dalla pagina di pagamento e ripreme «Prenota» (revisione della 1.0.272): con la stessa chiave il
 * gestionale ridà la stessa risposta, cioè una pagina di pagamento che dopo la scadenza o l'annullo non vale più.
 * - blocco ancora valido → stessa chiave, stessa pagina di pagamento;
 * - già pagato → pagina dell'esito, mai una seconda prenotazione;
 * - scaduto, annullato, rimborsato → chiave nuova;
 * - ora di scadenza passata (o quasi) ma blocco non ancora chiuso → «chiudi»: dall'orario non si capisce se il cliente ha
 *   pagato all'ultimo, quindi si chiede al gestionale di chiuderlo (vedi `dopoLaChiusura`).
 * `vista` null = il gestionale non risponde: decide l'orario.
 */
export function dopoIlRitorno(vista: { state: string; expiresAt: string } | null, scadenza: string, ora = Date.now()): "stessa" | "nuova" | "esito" | "chiudi" {
  if (vista?.state === "confermata") return "esito";
  if (vista?.state === "in_verifica") return "chiudi";
  if (vista && vista.state !== "in_attesa_pagamento") return "nuova";
  // Un minuto di margine: il tempo di aprire la pagina.
  return new Date(vista?.expiresAt ?? scadenza).getTime() - ora > 60_000 ? "stessa" : "chiudi";
}

/**
 * Risposta alla chiusura di un blocco: il gestionale chiude prima la pagina di Stripe e controlla il pagamento. Solo un blocco
 * che risulta chiuso senza pagamento lascia prenotare di nuovo; in ogni altro caso (pagato, Stripe non sicuro, nessuna
 * risposta) si va all'esito: mai due pagamenti.
 */
export const dopoLaChiusura = (stato: string | null | undefined): "nuova" | "esito" => (stato === "non_riuscita" || stato === "rimborsata" ? "nuova" : "esito");

export function motivoNonDisponibile(
  riga: Pick<WSearchRow, "reason" | "reasonCode" | "reasonValue" | "reasonLeg"> | undefined,
  minDriverAge?: number | null,
): { chiave: string; valori?: Record<string, number> } {
  const frase = riga?.reason ?? "";
  const codice = riga?.reasonCode ?? "";
  const conNumero = (chiave: string, ...valori: unknown[]) => {
    const n = valori.map(Number).find((x) => Number.isFinite(x) && x > 0);
    return n ? { chiave, valori: { n } } : { chiave: "sito.motivo.non_disponibile" };
  };
  const eta = /^Età minima (\d+) anni/i.exec(frase);
  if (codice ? codice === "driver_age_category" : eta) return conNumero("sito.motivo.eta_minima", riga?.reasonValue, eta?.[1], minDriverAge);
  const giorni = /^Durata minima (\d+) giorni/i.exec(frase);
  if (codice ? codice === "min_duration" : giorni) return conNumero("sito.motivo.durata_minima", riga?.reasonValue, giorni?.[1]);
  // (1.0.268) Ritiro o riconsegna, per i motivi che possono riguardare l'uno o l'altra; senza, il testo generale.
  const tratta = riga?.reasonLeg === "pickup" || riga?.reasonLeg === "return" ? riga.reasonLeg : null;
  if (tratta && codice === "branch_closed_season") return { chiave: `sito.motivo.stagione.${tratta}` };
  if (tratta && (codice === "after_hours_not_available" || codice === "after_hours_slot")) return { chiave: `sito.motivo.orario.${tratta}` };
  if (codice) return { chiave: `sito.errori.${MOTIVI_SENZA_VALORI.includes(codice) ? codice : "price_unavailable"}` };
  if (/^Esaurita/i.test(frase)) return { chiave: "sito.errori.not_available" };
  if (/^Non prenotabile online/i.test(frase)) return { chiave: "sito.errori.price_unavailable" };
  return { chiave: "sito.motivo.non_disponibile" };
}

/** Anni compiuti in un giorno (AAAA-MM-GG), come `ageOn` del gestionale. */
export function etaAl(nascita: string, giorno: string): number {
  const [y, m, d] = nascita.split("-").map(Number) as [number, number, number];
  const [Y, M, D] = giorno.split("-").map(Number) as [number, number, number];
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
}

/**
 * Età del conducente, stessa regola di `checkDriver` del gestionale (decisione del responsabile del 16/12/2026): la minima
 * si conta al ritiro, la massima alla riconsegna. 86 anni compiuti vanno bene, 87 no, anche se si compiono durante il
 * noleggio («riconsegna»: il cliente lo sa prima di pagare). null = va bene.
 */
export function problemaEta(nascita: string, dal: string, al: string, regole: { driverAgeMin: number; driverAgeMax: number }): "fuori" | "riconsegna" | null {
  const eta = etaAl(nascita, dal);
  if (eta < regole.driverAgeMin || eta > regole.driverAgeMax) return "fuori";
  return etaAl(nascita, al) > regole.driverAgeMax ? "riconsegna" : null;
}

/**
 * Prenotazione da contare come acquisto (GA4 e Google Ads): solo pagata e confermata, mai di prova. In attesa, in verifica,
 * non riuscita o rimborsata: niente. Solo codice, importo e valuta: nessun dato della persona.
 */
export function acquistoDaContare(
  h: { state: string; totalCents: number; booking: { code: string } | null; siteTest?: boolean } | null | undefined,
): { reservationCode: string; value: number; currency: "EUR" } | null {
  if (!h || h.state !== "confermata" || !h.booking || h.siteTest || eCodiceProva(h.booking.code)) return null;
  if (!Number.isFinite(h.totalCents) || h.totalCents <= 0) return null;
  return { reservationCode: h.booking.code, value: h.totalCents / 100, currency: "EUR" };
}

/**
 * (18/12/2026, come il modello) Prezzo «al giorno» nella scheda dell'auto: il totale mostrato diviso per i giorni,
 * arrotondato al centesimo in su, così non si mostra mai meno del vero. È una media: comprende i supplementi già nel
 * totale. Per un giorno solo non serve (è il totale).
 */
export function prezzoAlGiorno(totalCents: number, days: number): number | null {
  if (!Number.isFinite(totalCents) || !Number.isInteger(days) || days <= 1 || totalCents <= 0) return null;
  return Math.ceil(totalCents / days);
}

/** «Cancellazione gratuita fino a N ore prima»: solo se il gestionale dà le ore e per questa ricerca il termine non è già passato. */
export function mostraAnnulloGratis(ore: number, termineScaduto: boolean): boolean {
  return Number.isFinite(ore) && ore > 0 && !termineScaduto;
}

/**
 * (gestionale 1.0.285) Le due scelte di pagamento si mostrano solo se il gestionale ha lo sconto «Paga ora» acceso, se
 * l'acconto è ancora possibile (ritiro non vicino) e se lo sconto è davvero il più conveniente e vale qualcosa:
 * altrimenti le due cifre sarebbero uguali e la scelta confonderebbe.
 */
export function scelteDiPagamento<A extends { totalCents: number }, O extends { totalCents: number; discountCents: number; applied: boolean }>(
  p: { payModes?: { acconto?: A; ora: O } | undefined } | null | undefined,
): { acconto: A; ora: O } | null {
  const m = p?.payModes;
  if (!m?.acconto || !m.ora.applied || m.ora.discountCents <= 0 || m.ora.totalCents >= m.acconto.totalCents) return null;
  return { acconto: m.acconto, ora: m.ora };
}

/**
 * (18/12/2026, come il modello) Collegamento a WhatsApp della sede con il messaggio già scritto. Il numero lo decide chi
 * chiama con la regola di tutto il sito (`whatsappSede`: quello del gestionale, poi quello confermato per la sede; mai
 * il telefono, che può essere un fisso); senza numero, il collegamento generale passato come ripiego.
 */
export function hrefWhatsappSede(numero: string | null, ripiego: string, testo: string): string {
  const base = numero ? `https://wa.me/${numero}` : ripiego;
  return `${base}?text=${encodeURIComponent(testo)}`;
}

/**
 * (18/12/2026, come il modello) «Aggiunto: … in tutto»: l'importo dell'extra scelto è quello della sua riga nel
 * preventivo (`kind: "extra"`, stesso `code`). Senza righe (prezzo in arrivo) o senza la riga: niente scritta.
 */
export function totaleExtraDaRighe(
  righe: readonly { kind: string; code?: string | null; totalCents: number }[] | undefined,
  code: string,
): number | null {
  if (!righe || !code) return null;
  return righe.find((l) => l.kind === "extra" && l.code === code)?.totalCents ?? null;
}

/**
 * (18/12/2026, come il modello) Fasce d'età da proporre nella ricerca, ricavate dal gestionale: limiti online
 * (`rules.driverAgeMin/Max`) e supplementi attivi (`ageSurcharges`). Niente numeri scritti nel sito. Senza supplementi
 * non c'è niente da scegliere (elenco vuoto). `valore` è l'età che si manda al gestionale per le fasce con supplemento;
 * null per quelle senza (non si manda niente: il prezzo è quello di sempre).
 */
export function fasceEta(config: Pick<WConfig, "rules" | "ageSurcharges"> | null): { min: number; max: number; valore: number | null }[] {
  if (!config) return [];
  const { driverAgeMin: min, driverAgeMax: max } = config.rules;
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) return [];
  const con = (config.ageSurcharges ?? [])
    .filter((s) => s.dailyCents > 0)
    .map((s) => ({ min: Math.max(min, s.minAge), max: Math.min(max, s.maxAge ?? max) }))
    .filter((s) => s.min <= s.max)
    .sort((a, b) => a.min - b.min);
  if (!con.length) return [];
  const fasce: { min: number; max: number; valore: number | null }[] = [];
  let da = min;
  for (const s of con) {
    if (s.min < da) continue; // fasce sovrapposte nel gestionale: si tiene la prima
    if (s.min > da) fasce.push({ min: da, max: s.min - 1, valore: null });
    fasce.push({ min: s.min, max: s.max, valore: s.min });
    da = s.max + 1;
  }
  if (da <= max) fasce.push({ min: da, max, valore: null });
  // Tutte con supplemento, o tutte senza: la tendina non aiuterebbe.
  return fasce.some((f) => f.valore == null) ? fasce : [];
}

/**
 * (revisione del 18/12/2026) Fascia scelta nella tendina: quella che comincia dall'età scritta, altrimenti la più ampia
 * senza supplemento. Le fasce si riconoscono dall'età minima, che è unica anche con due fasce senza supplemento.
 */
/**
 * (19/12/2026, revisione) L'età da mettere nell'indirizzo per la fascia scelta: niente per la predefinita (indirizzi
 * puliti), l'inizio della fascia per le altre. Con supplemento va poi al gestionale; senza, serve solo a ritrovare la
 * scelta nella tendina alla pagina dopo (`viaggioDa` non la manda).
 */
export function etaPerIndirizzo<F extends { min: number; max: number; valore: number | null }>(fasce: readonly F[], fascia: F | null): number | undefined {
  if (!fascia) return undefined;
  return fascia.valore != null || fascia !== fasciaScelta(fasce, "") ? fascia.min : undefined;
}

export function fasciaScelta<F extends { min: number; max: number; valore: number | null }>(fasce: readonly F[], eta: string): F | null {
  const scritta = fasce.find((f) => String(f.min) === eta);
  if (scritta) return scritta;
  const senza = fasce.filter((f) => f.valore == null).sort((a, b) => b.max - b.min - (a.max - a.min));
  return senza[0] ?? null;
}
