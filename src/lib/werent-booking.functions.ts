import { consensoDaMandare } from "@/lib/sito/consenso-marketing";
import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";

import { CODICI_LINGUA } from "@/i18n/lingue";
import { allow, clientIp } from "@/lib/antispam.server";
import { romeToIso, WerentApiError, werentApi } from "@/lib/werent-api.server";

/**
 * Prenotazione sul sito collegata al gestionale We Rent (lotto 7b).
 * Prezzi, disponibilità e regole arrivano sempre dal gestionale: il sito non calcola nulla da sé.
 * Ogni funzione restituisce { ok: true, data } oppure { ok: false, code, message } (messaggio per il cliente).
 */

export type Result<T> = { ok: true; data: T } | { ok: false; code: string; message: string; motivo?: string };

async function avvolgi<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof WerentApiError) {
      const motivo = e.dettagli?.["reason"];
      return { ok: false, code: e.code, message: e.message, ...(typeof motivo === "string" ? { motivo } : {}) };
    }
    if (e instanceof z.ZodError)
      return { ok: false, code: "invalid", message: e.issues[0]?.message ?? "Dati non validi" };
    console.error("werent-booking", e);
    return {
      ok: false,
      code: "error",
      message: "Prenotazione online momentaneamente non disponibile: riprova tra poco o contattaci",
    };
  }
}

/**
 * Le funzioni del server usate anche da altri file si esportano con `createServerOnlyFn`: il codice del browser non porta
 * con sé né loro né i file `.server` che usano (in sviluppo la pagina non partiva).
 */
export const wrap = createServerOnlyFn(avvolgi) as typeof avvolgi;

/* ------------------------------------------------------------------ tipi (come li restituisce il gestionale) */

/** Orario di una sede: giorno 1 = lunedì … 7 = domenica; «closesAt» prima di «opensAt» = chiude dopo mezzanotte. */
export type WOrario = { weekday: number; opensAt: string; closesAt: string };
export type WBranch = {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string | null;
  isAirport: boolean;
  afterHoursAvailable: boolean;
  afterHoursFeeCents: number | null;
  /** Stagione «MM-GG» (es. Olbia): fuori stagione il gestionale risponde branch_closed_season. */
  seasonStart: string | null;
  seasonEnd: string | null;
  // (P4, 14/12/2026) Campi per le pagine delle sedi (gestionale 15.2): facoltativi, il sito regge anche senza.
  email?: string | null;
  mobile?: string | null;
  postalCode?: string | null;
  province?: string | null;
  description?: string | null;
  afterHoursNotes?: string | null;
  shuttleAvailable?: boolean;
  showFlightDetails?: boolean;
  /** (1.0.257) WhatsApp della sede, con prefisso; null se la sede non l'ha (allora il numero di company.ts). */
  whatsapp?: string | null;
  /** (1.0.257) Punto d'incontro e navetta nella lingua chiesta (poi inglese, poi italiano); null se non scritti. */
  meetingPoint?: string | null;
  shuttleInfo?: string | null;
  openingHours?: WOrario[];
  pickupHours?: WOrario[];
  returnHours?: WOrario[];
  closedDays?: string[];
  specialDays?: { day: string; opensAt: string; closesAt: string }[];
};
export type WCategory = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  exampleModels: string | null;
  seats: number | null;
  doors: number | null;
  largeBags: number | null;
  smallBags: number | null;
  transmission: string | null;
  fuelType: string | null;
  isCommercial: boolean;
  minDriverAge: number | null;
  protectionTier: number;
  depositCents: number | null;
};
export type WExtra = {
  id: string;
  code: string;
  name: string;
  pricing: "giorno" | "noleggio";
  priceCents: number;
  priceTier2Cents: number | null;
  maxPerRentalCents: number | null;
  /** (1.0.269) Extra a giorno: giorni che si addebitano almeno e al massimo; null o assenti se non ci sono limiti. */
  minChargeDays?: number | null;
  maxChargeDays?: number | null;
  /** (1.0.257) Quantità massima per noleggio (1 per un servizio non quantificabile, mai oltre 5). */
  maxQuantity?: number;
};
export type WProtection = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  dailyPriceCents: number;
  dailyPriceTier2Cents: number | null;
  depositByCategory: Record<string, number>;
  recommended?: boolean;
  coveredDamages?: string[];
  excludedDamages?: string[];
  /**
   * Per categoria: prezzo al giorno e cauzione che il cliente vede prima di scegliere (gestionale 17.2). Arrivano anche
   * `damageDeductibleCents` e `theftDeductibleCents`, ma qui non ci sono apposta: prima della 1.0.271 per Smart e All
   * Inclusive valgono come per Basic (16/12/2026). `damageVehicleValue` c'è solo dalla 1.0.271: vedi `franchigiaPerCliente`.
   */
  byCategory?: {
    categoryId: string;
    dailyPriceCents: number;
    depositCents: number | null;
    damageVehicleValue?: boolean;
  }[];
  /** Dalla 1.0.271 testo per il cliente nella lingua chiesta; prima nota interna: si legge solo con `franchigiaPerCliente`. */
  deductibleNote?: string | null;
};
export type WRules = {
  driverAgeMin: number;
  driverAgeMax: number;
  minLeadHours: number;
  holdMinutes: number;
  advancePct: number;
  fullPaymentWithinDays: number;
  /** (gestionale 1.0.285) Sconto «Paga ora» in percento; 0 o assente = spento. */
  payNowDiscountPct?: number;
  cancellationNoticeHours: number;
  cancellationMinPenaltyCents: number;
  /** (1.0.271) Senza protezione non si prenota online. Manca nei gestionali più vecchi: allora si può. */
  protectionRequired?: boolean;
  /** Prenotazioni online accese nel gestionale? Se `enabled` è falso il sito mostra i prezzi ma non fa pagare. */
  onlineBooking?: { enabled: boolean; live: boolean; mode: "test" | "live" };
};
export type WConfig = {
  branches: WBranch[];
  categories: WCategory[];
  extras: WExtra[];
  protections: WProtection[];
  oneWay: { fromBranchId: string; toBranchId: string; feeCents: number; allowed: boolean }[];
  rules: WRules;
  /** (1.0.281) Supplementi per età attivi: gli stessi che applica il preventivo. Manca nei gestionali più vecchi. */
  ageSurcharges?: { minAge: number; maxAge: number | null; dailyCents: number; maxPerRentalCents: number | null }[];
  /** (1.0.256) Chiave pubblica di Turnstile: null = verifica spenta (il gestionale non la controlla). */
  turnstileSiteKey?: string | null;
  /** (1.0.256) Chiave di prova (anteprima): le prenotazioni sono «prova sito», codice PROVA-…, nessuna auto bloccata. */
  siteTest?: boolean;
  /** (1.0.264) Funzioni accese nel gestionale. Manca in quelli più vecchi: allora è tutto spento. */
  features?: { reports?: boolean; monthlyPrices?: boolean };
};
export type WLine = {
  kind: string;
  /** In `GET /bookings/:code` arriva dalla 1.0.267 del gestionale: prima manca (src/lib/sito/righe.ts). */
  code?: string | null;
  label: string;
  quantity: number;
  unitCents: number;
  totalCents: number;
};
export type WQuote = {
  days: number;
  dailyRateCents: number | null;
  lines: WLine[];
  totalCents: number;
  afterHoursPickup: boolean;
  afterHoursReturn: boolean;
};
export type WSearchRow = {
  categoryId: string;
  code: string;
  available: boolean;
  /** Motivo in italiano, scritto per le persone («Esaurita per queste date»): non è un codice. */
  reason: string | null;
  /** Codice del motivo: arriva dalla 1.0.267 del gestionale, prima non c'è. */
  reasonCode?: string | null;
  /** Il numero del motivo: età minima o giorni minimi (1.0.267). */
  reasonValue?: number | null;
  /** Se il motivo della sede riguarda il ritiro o la riconsegna (1.0.268). */
  reasonLeg?: string | null;
  /** (gestionale 1.0.285) Totale pagando tutto ora, accanto al prezzo normale; assente a sconto spento. */
  payNowOption?: WPagaOra;
  quote: WQuote | null;
  depositCents: number | null;
};
export type WFullQuote = {
  available: boolean;
  quote: WQuote;
  payNow: { amountCents: number; full: boolean };
  payAtPickupCents: number;
  depositCents: number | null;
  /** (gestionale 1.0.285) Solo con lo sconto «Paga ora» acceso: modo che vale e le due scelte con le loro cifre. */
  payMode?: "ora" | "acconto";
  payModes?: { acconto?: { totalCents: number; payNowCents: number; payAtPickupCents: number }; ora: WPagaOra };
};
export type WPagaOra = { discountPct: number; totalCents: number; discountCents: number; applied: boolean };
/**
 * Risposta di POST /bookings: nessun numero di prenotazione finché il cliente non paga. C'è solo il blocco temporaneo
 * dell'auto (hold), che si segue con GET /holds/:id sulla pagina /prenotazione/esito.
 */
export type WBookingCreated = {
  holdId: string;
  holdToken: string;
  state: "in_attesa_pagamento";
  expiresAt: string;
  statusUrl: string;
  checkout: { url: string; expiresAt: string };
  payNow: { amountCents: number; full: boolean };
  payAtPickupCents: number;
  totalCents: number;
  depositCents: number | null;
  siteTest?: boolean;
};
export type WHoldView = {
  holdId: string;
  state: "in_attesa_pagamento" | "in_verifica" | "confermata" | "non_riuscita" | "rimborsata";
  expiresAt: string;
  totalCents: number;
  payNowCents: number;
  payment: { url: string; amountCents: number; expiresAt: string } | null;
  booking: { code: string; manageToken: string; manageUrl: string } | null;
  siteTest?: boolean;
  /** (gestionale 1.0.284; prima il campo non c'è) Sede, categoria e scelta di pagamento, per la misura dell'acquisto. */
  summary?: { pickupBranch: string | null; categoryCode: string | null; isCommercial: boolean; payNowFull: boolean } | null;
};
export type WBookingView = {
  code: string;
  state:
    | "in_attesa_pagamento"
    | "confermata"
    | "richiesta"
    | "in_preparazione"
    | "in_corso"
    | "restituita"
    | "chiusa"
    | "annullata"
    | "no_show";
  status: string;
  customer: { firstName: string | null; lastName: string | null; email: string | null };
  category: { code: string; name: string; exampleModels: string | null };
  pickup: {
    at: string;
    branch: { id: string; code: string; name: string; address: string; phone: string | null };
    afterHours: boolean;
  };
  return: {
    at: string;
    branch: { id: string; code: string; name: string; address: string; phone: string | null };
    afterHours: boolean;
  };
  protection: { code: string; name: string } | null;
  lines: WLine[];
  totalCents: number;
  paidCents: number;
  payAtPickupCents: number;
  depositCents: number | null;
  payment: { url: string; amountCents: number; expiresAt: string } | null;
  paymentDueBy: string | null;
  cancellation: {
    possible: boolean;
    free: boolean;
    penaltyCents: number;
    refundCents: number;
    noticeHours: number | null;
    /** (1.0.269) Perché non si annulla online: iniziata, consegnata, broker, stato. Prima il campo non c'era. */
    reason?: string | null;
  };
  cancelReason: string | null;
  siteTest?: boolean;
  /** (1.0.264) Cambio date: se il campo non c'è il gestionale non ha la funzione. */
  change?: {
    possible: boolean;
    reason: string | null;
    message: string | null;
    request: { code: string; status: string; pickupAt: string; returnAt: string; createdAt: string } | null;
  } | null;
};

/* ------------------------------------------------------------------ input */

/** (P5) Le 9 lingue del sito: il gestionale le accetta tutte (1.0.256) e ripiega sull'inglese per i suoi nomi. */
const lang = z.enum(CODICI_LINGUA).default("it");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data non valida");
const hhmm = z.string().regex(/^\d{2}:\d{2}$/, "Ora non valida");

const tripInput = z.object({
  pickupBranchId: z.string().uuid(),
  returnBranchId: z.string().uuid(),
  dateFrom: isoDate,
  timeFrom: hhmm,
  dateTo: isoDate,
  timeTo: hhmm,
  driverBirthDate: isoDate.nullish(),
  /** (gestionale 1.0.281) Età dichiarata nella ricerca: vale finché non c'è la data di nascita, che vince sempre. */
  driverAge: z.number().int().min(0).max(120).nullish(),
  lang,
});

const choiceInput = tripInput.extend({
  categoryId: z.string().uuid(),
  extras: z
    .array(z.object({ extraId: z.string().uuid(), quantity: z.number().int().min(0).max(5) }))
    .max(20)
    .default([]),
  insurancePackageId: z.string().uuid().nullish(),
  /** Codice promo: lo valuta il gestionale (vale solo se è lo sconto più conveniente). */
  couponCode: z.string().trim().max(40).nullish(),
  /** (gestionale 1.0.285) «ora» = paga tutto subito con lo sconto «Paga ora», se il gestionale lo ha acceso. */
  payMode: z.enum(["ora", "acconto"]).optional(),
});

function trip(t: z.infer<typeof tripInput>) {
  return {
    pickupBranchId: t.pickupBranchId,
    returnBranchId: t.returnBranchId,
    pickupAt: romeToIso(t.dateFrom, t.timeFrom),
    returnAt: romeToIso(t.dateTo, t.timeTo),
    ...(t.driverBirthDate ? { driverBirthDate: t.driverBirthDate } : t.driverAge != null ? { driverAge: t.driverAge } : {}),
    lang: t.lang,
  };
}

/* ------------------------------------------------------------------ funzioni */

/**
 * (P4, 14/12/2026) Il catalogo (sedi, categorie, regole) lo chiedono quasi tutte le pagine: si tiene in memoria un
 * minuto per lingua, così le pagine non fanno una richiesta al gestionale a ogni visita (il gestionale conta le
 * richieste di tutto il sito insieme). Gli errori non si tengono: la volta dopo si riprova.
 * (15/12/2026) Si tiene la risposta arrivata, mai la richiesta in corso: su Cloudflare una richiesta appartiene alla
 * visita che l'ha aperta, e se quella si interrompe chi la aspettava da un'altra visita resterebbe fermo.
 */
const configInMemoria = new Map<string, { scade: number; dati: WConfig }>();
// In locale (vite dev) un secondo: le prove nel browser cambiano gli interruttori del gestionale finto tra un passo e l'altro.
const CONFIG_MS = import.meta.env.DEV ? 1_000 : 60_000;
export async function configDalGestionale(lingua: string, adesso = Date.now(), attesaMs?: number): Promise<WConfig> {
  const v = configInMemoria.get(lingua);
  if (v && v.scade > adesso) return v.dati;
  const dati = await werentApi<WConfig>("GET", `/config?lang=${lingua}`, undefined, {}, undefined, attesaMs);
  configInMemoria.set(lingua, { scade: adesso + CONFIG_MS, dati });
  return dati;
}
/** Solo per le prove. */
export function svuotaConfigInMemoria() {
  configInMemoria.clear();
}

export const werentConfig = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ lang }).parse(input ?? {}))
  .handler(async ({ data }) => wrap(() => configDalGestionale(data.lang)));

/** Troppe richieste dallo stesso indirizzo: stesso errore del gestionale (429), messaggio per il cliente. */
export const guard = createServerOnlyFn((scope: string, max: number, windowMs: number) => {
  if (!allow(scope, clientIp(), max, windowMs))
    throw new WerentApiError(
      429,
      "too_many_requests",
      windowMs > 60_000
        ? "Troppi tentativi in poco tempo: attendi qualche minuto e riprova, oppure contattaci"
        : "Troppe richieste in poco tempo: attendi un minuto e riprova",
    );
});
// (revisione del 27/11) Il gestionale conta le richieste di TUTTO il sito insieme (120 al minuto per ricerca e preventivo,
// 60 per l'esito): un solo visitatore non deve poterne consumare la gran parte.
const MINUTE = 60_000;

/**
 * Ricerca e preventivo, con il limite per visitatore. Li usano le funzioni chiamate dal browser e la pagina preparata dal
 * server (src/lib/sito/prezzi.server.ts): stesso conteggio, così aprire pagine a raffica non aggira il freno.
 */
export async function cercaDalGestionale(input: unknown, attesaMs?: number): Promise<{ results: WSearchRow[] }> {
  const data = tripInput.parse(input);
  guard("search", 20, MINUTE);
  return werentApi("POST", "/search", trip(data), {}, undefined, attesaMs);
}

export async function preventivoDalGestionale(input: unknown, attesaMs?: number): Promise<WFullQuote> {
  const data = choiceInput.parse(input);
  guard("quote", 40, MINUTE);
  return werentApi(
    "POST",
    "/quote",
    {
      ...trip(data),
      categoryId: data.categoryId,
      extras: data.extras,
      insurancePackageId: data.insurancePackageId ?? null,
      ...(data.couponCode ? { couponCode: data.couponCode } : {}),
      ...(data.payMode === "ora" ? { payMode: "ora" } : {}),
    },
    {},
    undefined,
    attesaMs,
  );
}

export const werentSearch = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => tripInput.parse(input))
  .handler(async ({ data }) => wrap(() => cercaDalGestionale(data)));

export const werentQuote = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => choiceInput.parse(input))
  .handler(async ({ data }) => wrap(() => preventivoDalGestionale(data)));

const bookingInput = choiceInput.extend({
  driverBirthDate: isoDate,
  customer: z.object({
    firstName: z.string().trim().min(1, "Inserisci il nome").max(80),
    lastName: z.string().trim().min(1, "Inserisci il cognome").max(80),
    email: z.string().trim().email("Email non valida").max(200),
    phone: z.string().trim().min(5, "Telefono non valido").max(40),
  }),
  flightNumber: z.string().trim().max(20).nullish(),
  notes: z.string().trim().max(1000).nullish(),
  acceptTerms: z.literal(true),
  acceptPrivacy: z.literal(true),
  /** Consenso marketing: facoltativo, mai preselezionato; il gestionale lo registra con data e canale «sito». */
  marketingConsent: z.boolean().default(false).transform((v) => consensoDaMandare(v)),
  /**
   * Gettone Turnstile: lo verifica il GESTIONALE (1.0.256, decisione del responsabile del 14/12/2026), con la chiave
   * pubblica che dà /config. Il sito lo passa e basta: un gettone vale una volta sola, una seconda verifica qui lo
   * brucerebbe.
   */
  turnstileToken: z.string().max(4096).nullish(),
  /** (P5) Provenienza della pubblicità letta all'arrivo, solo con il consenso: mai dati personali, al massimo 200 caratteri. */
  gclid: z.string().trim().max(200).nullish(),
  gbraid: z.string().trim().max(200).nullish(),
  wbraid: z.string().trim().max(200).nullish(),
  utmSource: z.string().trim().max(200).nullish(),
  utmMedium: z.string().trim().max(200).nullish(),
  utmCampaign: z.string().trim().max(200).nullish(),
  /** (gestionale 1.0.284) Parola chiave, annuncio e pagina di arrivo (solo percorso e parametri utm). */
  utmTerm: z.string().trim().max(200).nullish(),
  utmContent: z.string().trim().max(200).nullish(),
  landingPage: z.string().trim().max(500).regex(/^\/(?!\/)\S*$/).nullish().catch(null),
  /** Campo trappola, invisibile alle persone: se arriva pieno è un programma. */
  website: z.string().max(200).nullish(), // nome del campo nella funzione; nel modulo il campo ha un nome che i gestori di password non compilano
  /** Generata dal browser una volta per tentativo: un doppio clic non crea due prenotazioni. */
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,80}$/),
});

export const werentBook = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => bookingInput.parse(input))
  .handler(async ({ data }) => {
    const {
      idempotencyKey,
      turnstileToken,
      website,
      dateFrom: _a,
      timeFrom: _b,
      dateTo: _c,
      timeTo: _d,
      // (revisione del 18/12/2026) L'età della ricerca non serve alla prenotazione: lì c'è la data di nascita.
      driverAge: _eta,
      ...rest
    } = data;
    return wrap(async () => {
      // Al massimo 6 tentativi di prenotazione in 10 minuti dallo stesso indirizzo.
      guard("book", 6, 10 * MINUTE);
      const refused = new WerentApiError(
        422,
        "antispam",
        "Non siamo riusciti a verificare la richiesta: ricarica la pagina e riprova, oppure contattaci",
      );
      if (website) throw refused;
      return werentApi<WBookingCreated>(
        "POST",
        "/bookings",
        {
          ...rest,
          ...trip(data),
          driverBirthDate: data.driverBirthDate,
          ...(turnstileToken ? { turnstileToken } : {}),
        },
        // L'indirizzo del visitatore (Turnstile e limiti, API-SITO §3bis) lo aggiunge werentApi a ogni chiamata.
        { "idempotency-key": idempotencyKey },
      );
    });
  });

/* ------------------------------------------------------------------ blocco dell'auto durante il pagamento */

const holdInput = z.object({
  h: z.string().uuid(),
  t: z.string().trim().min(10).max(128),
});
const holdPath = (d: z.infer<typeof holdInput>) => `/holds/${encodeURIComponent(d.h)}`;

/** Esito del pagamento: di ritorno da Stripe il gestionale verifica subito l'incasso. */
export const werentHold = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => holdInput.parse(input))
  .handler(async ({ data }) =>
    wrap(() => {
      guard("hold", 30, MINUTE);
      return werentApi<WHoldView>("GET", `${holdPath(data)}?t=${encodeURIComponent(data.t)}`);
    }),
  );

/** Riprendere il pagamento finché il blocco vale (pagina di Stripe chiusa per errore). */
export const werentHoldPay = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => holdInput.parse(input))
  .handler(async ({ data }) =>
    wrap(() => {
      guard("hold-pay", 10, MINUTE);
      return werentApi<{ checkout: { url: string; expiresAt: string }; amountCents: number }>(
        "POST",
        `${holdPath(data)}/pay`,
        { t: data.t },
      );
    }),
  );

/** Rinuncia: l'auto si libera subito. */
export const werentHoldCancel = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => holdInput.parse(input))
  .handler(async ({ data }) =>
    wrap(() => {
      guard("hold-cancel", 10, MINUTE);
      return werentApi<{ hold: WHoldView }>("POST", `${holdPath(data)}/cancel`, { t: data.t });
    }),
  );

const manageInput = z.object({
  code: z.string().trim().min(4).max(40),
  t: z.string().trim().min(10).max(64),
  lang,
});

export const werentBooking = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => manageInput.parse(input))
  .handler(async ({ data }) =>
    wrap(() =>
      werentApi<WBookingView>(
        "GET",
        `/bookings/${encodeURIComponent(data.code)}?t=${encodeURIComponent(data.t)}&lang=${data.lang}`,
      ),
    ),
  );

export const werentCancel = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => manageInput.parse(input))
  .handler(async ({ data }) =>
    wrap(() =>
      werentApi<{
        penaltyCents: number;
        refundedCents: number;
        notRefundedCents: number;
        booking: WBookingView;
      }>("POST", `/bookings/${encodeURIComponent(data.code)}/cancel`, {
        t: data.t,
        lang: data.lang,
      }),
    ),
  );

// (revisione del 27/11) Tolta «werentResumePayment»: chiamava «/bookings/:code/pay», che nel gestionale non esiste. La pagina
// della prenotazione usa l'indirizzo di pagamento che arriva già con la prenotazione (`payment.url`).

/* ------------------------------------------------------------------ pagine legali (P7) */

/** Pagine legali del sito. L'accessibilità non è nel gestionale: il testo è solo del sito. */
export const TIPI_LEGALI = ["privacy", "cookie", "termini", "condizioni", "accessibilita"] as const;
export type TipoLegale = (typeof TIPI_LEGALI)[number];
/** Tipi che il gestionale conosce (`GET /testi-legali/:tipo`, 1.0.257): «termini» e «condizioni» sono lo stesso testo. */
export const TIPI_LEGALI_GESTIONALE = ["privacy", "cookie", "termini", "condizioni"] as const;
export type TipoLegaleGestionale = (typeof TIPI_LEGALI_GESTIONALE)[number];
/**
 * Testo integrale italiano in vigore (API-SITO §3quater, 1.0.257). `status`: «approvato» oppure «in_revisione» (in uso,
 * in attesa del legale). Il testo è in `body`, Markdown semplice; `lang` è sempre «it».
 */
export type WTestoLegale = {
  tipo: string;
  code: string;
  version: string;
  title: string;
  status: "approvato" | "in_revisione" | string;
  effectiveFrom: string;
  publishedAt: string | null;
  format: "markdown";
  body: string;
  lang: "it";
  requestedLang?: string;
  translated?: boolean;
};

/**
 * Il testo legale cambia di rado: si tiene in memoria 10 minuti (un minuto in locale). Gli errori non si tengono e la
 * pagina usa il testo di riserva del sito. Si tiene solo la risposta arrivata, come per il catalogo: una richiesta ancora
 * in corso tenuta in memoria farebbe aspettare tutti i visitatori della stessa copia del Worker (revisione del 16/12/2026).
 */
const legaliInMemoria = new Map<string, { scade: number; dati: WTestoLegale }>();
const LEGALI_MS = import.meta.env.DEV ? 1_000 : 10 * 60_000;
export async function testoLegaleDalGestionale(tipo: TipoLegaleGestionale, adesso = Date.now()): Promise<WTestoLegale> {
  const v = legaliInMemoria.get(tipo);
  if (v && v.scade > adesso) return v.dati;
  const r = await werentApi<WTestoLegale>("GET", `/testi-legali/${tipo}?lang=it`);
  if (!r || typeof r.body !== "string" || !r.body.trim()) throw new WerentApiError(502, "testo_vuoto", "Testo non disponibile");
  legaliInMemoria.set(tipo, { scade: adesso + LEGALI_MS, dati: r });
  return r;
}
/** Solo per le prove. */
export function svuotaLegaliInMemoria() {
  legaliInMemoria.clear();
}

export const werentTestoLegale = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ tipo: z.enum(TIPI_LEGALI_GESTIONALE) }).parse(input))
  .handler(async ({ data }) => wrap(() => testoLegaleDalGestionale(data.tipo)));

/* ------------------------------------------------------------------ gestisci prenotazione senza account (P6) */

const cercaInput = z.object({
  code: z.string().trim().min(4, "Numero non valido").max(40).regex(/^[A-Za-z0-9-]+$/, "Numero non valido"),
  email: z.string().trim().email("Email non valida").max(200),
  lang,
  turnstileToken: z.string().max(4096).nullish(),
  /** Campo trappola, invisibile alle persone. */
  website: z.string().max(200).nullish(),
});

/**
 * Ricerca della prenotazione con numero ed email (`POST /prenotazioni/cerca`, gestionale 14/12/2026): il gestionale
 * risponde sempre allo stesso modo, così non si capisce se la prenotazione esiste, e manda il link per email. Qui si
 * limita la frequenza per indirizzo e si passa il gettone di Turnstile, che verifica il gestionale.
 */
export const werentCercaPrenotazione = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => cercaInput.parse(input))
  .handler(async ({ data }) =>
    wrap(async () => {
      // Al massimo 5 richieste in 10 minuti dallo stesso indirizzo.
      guard("cerca", 5, 10 * MINUTE);
      const { website, turnstileToken, ...rest } = data;
      // Programma automatico: stessa risposta di sempre, nessuna richiesta al gestionale.
      if (website) return { sent: true };
      // Risposta del gestionale: sempre 202 { ok: true } (1.0.257), senza dati.
      await werentApi<unknown>("POST", "/prenotazioni/cerca", {
        ...rest,
        code: rest.code.toUpperCase(),
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      return { sent: true };
    }),
  );
