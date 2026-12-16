/**
 * Area riservata dei clienti (pacchetto P8) collegata all'area cliente del gestionale 1.0.259 (API-SITO §3quinquies;
 * decisioni del responsabile del 14/12/2026): accesso con codice di 6 cifre via email, con password e con passkey;
 * registrazione con verifica dell'email; profilo con i soli campi che il gestionale lascia cambiare; documenti; PDF delle
 * fatture; noleggi con sede, categoria e link a Gestisci e al check-in.
 *
 * La sessione del gestionale (30 giorni) resta in un cookie HttpOnly del sito, mai leggibile dagli script della pagina e
 * mai restituita al browser: al gestionale va nell'intestazione `x-member-token`. Il cliente non parla mai direttamente con
 * il gestionale: chiama le funzioni del server qui sotto, che usano la chiave del sito e mandano l'indirizzo del
 * visitatore (src/lib/werent-api.server.ts).
 *
 * Il vecchio accesso con il link per email (`/member/access`, `/member/activate`) resta per i link già mandati
 * (`/area-riservata?accesso=` e il benvenuto `?attiva=`).
 */
import { consensoDaMandare } from "@/lib/sito/consenso-marketing";
import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { z } from "zod";

import { CODICI_LINGUA } from "@/i18n/lingue";
import { allow, clientIp } from "@/lib/antispam.server";
import { WerentApiError, werentApi } from "@/lib/werent-api.server";

import { ANTEPRIMA_SCADUTA } from "./chiamate";

/** Nome del cookie della sessione: `__Host-` = solo https, solo questo dominio, percorso «/». */
export const COOKIE_AREA = "__Host-werent_area";
const GIORNI_SESSIONE = 30;

export type AreaMe = {
  name: string;
  email: string;
  level: string | null;
  label: string | null;
  daysThisYear: number;
  daysLastYear: number;
};

/** Link del sito ricavato da quello del gestionale: numero e gettone, la pagina mette la lingua. */
export type LinkSito = { code: string; t: string };

export type AreaNoleggio = {
  code: string;
  status: string;
  pickupAt: string;
  returnAt: string;
  totalCents: number | null;
  days: number | null;
  pickupBranchName: string | null;
  returnBranchName: string | null;
  categoryName: string | null;
  gestisci: LinkSito | null;
  checkin: LinkSito | null;
};
export type AreaFattura = { id: string; number: string; issueDate: string; totalCents: number; status: string };

export type AreaProfilo = {
  kind: string;
  firstName: string | null;
  lastName: string | null;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  language: string | null;
  address: { line: string | null; postalCode: string | null; city: string | null; province: string | null; country: string | null };
  consents: { privacyNoticeAt: string | null; marketing: boolean; marketingConsentAt: string | null };
  lockedFields: string[];
};

export const TIPI_DOCUMENTO = ["patente_fronte", "patente_retro", "documento_fronte", "documento_retro"] as const;
export type TipoDocumento = (typeof TIPI_DOCUMENTO)[number];
export type AreaDocumento = { id: string; kind: string; status: "da_verificare" | "verificato"; uploadedAt: string; via: string | null };

export type AreaMetodi = { email: string; password: { set: boolean; setAt: string | null }; passkeys: number; passkeysAvailable: boolean };
export type AreaPasskey = { id: string; name: string | null; createdAt: string; lastUsedAt: string | null };

/**
 * Errori con un testo proprio nelle 9 lingue (`sito.errori.<codice>`). Gli altri diventano «generico»: i `message` del
 * gestionale sono in italiano e non si mostrano nelle altre lingue.
 */
export const ERRORI_AREA = [
  "member_auth",
  "invalid_code",
  "invalid_credentials",
  "weak_password",
  "current_password_required",
  "invalid_password",
  "turnstile_failed",
  "too_many_attempts",
  "too_many_requests",
  "invalid_data",
  "passkeys_unavailable",
  "passkey_not_supported",
  "passkey_cancelled",
  "invalid_passkey",
  "passkey_exists",
  "invalid_file_type",
  "file_too_large",
  "not_found",
  "checkin_not_found",
  "link_expired",
  "checkin_closed",
  "site_test_checkin",
  "checkin_incomplete",
  "acceptance_required",
  "no_legal_text",
  "terms_changed",
  "site_test_member_write",
  "too_many_uploads",
  // (gestionale 1.0.261) Email, password o sessioni cambiate mentre la chiamata era in corso; conducente del posto cambiato.
  "account_changed",
  "driver_changed",
  ANTEPRIMA_SCADUTA,
  "driver_missing",
  "driver_troppo_giovane",
  "driver_troppo_anziano",
  "driver_patente_scaduta",
  "driver_documento_scaduto",
  // (gestionale 1.0.269) Persona già in un altro posto; età minima della categoria.
  "driver_duplicate",
  "driver_age_category",
  "invalid_driver",
  // (gestionale 1.0.264) Segnalazioni con foto.
  "reports_unavailable",
  "customer_email_missing",
  "too_many_reports",
  "too_many_photos",
  "report_closed",
  "idempotency_mismatch",
  "unreachable",
] as const;
export type CodiceErrore = (typeof ERRORI_AREA)[number] | "generico";

/** Codice del gestionale → codice con testo; `driver_<motivo>` nuovi diventano il testo generico del conducente. */
export function codiceErrore(codice: string | null | undefined, status = 0): CodiceErrore {
  if (codice && (ERRORI_AREA as readonly string[]).includes(codice)) return codice as CodiceErrore;
  if (codice?.startsWith("driver_")) return "invalid_driver";
  if (status === 429) return "too_many_attempts";
  if (status === 422 || status === 400) return "invalid_data";
  if (status === 413) return "file_too_large";
  if (status === 415) return "invalid_file_type";
  if (status === 401) return "unreachable"; // chiave del sito non valida: per il cliente è «non raggiungibile»
  if (status >= 500 || codice === "not_configured") return "unreachable";
  return "generico";
}
/**
 * Chiave del testo di un errore. (revisione del 15/12/2026, M1) `not_found` nell'area è una fattura o una scheda che non
 * c'è; nel check-in è la prenotazione del link: due testi distinti.
 */
export function chiaveErroreArea(codice: string, dove: "area" | "checkin" = "area"): string {
  const c = codiceErrore(codice);
  return `sito.errori.${dove === "checkin" && c === "not_found" ? "checkin_not_found" : c}`;
}

/**
 * Errori dei caricamenti. Il limite giornaliero (20 file per cliente) dal gestionale 1.0.260 ha il suo codice,
 * `429 too_many_uploads`. Prima era quello dei tentativi ogni 15 minuti, distinto solo dal messaggio («Troppi caricamenti
 * oggi…», revisione del 15/12/2026, B3): si riconosce ancora, per un gestionale tornato alla versione di prima.
 */
export function codiceErroreCaricamento(codice: string | null | undefined, status: number, messaggio: string): CodiceErrore {
  if (status === 429 && codice === "too_many_attempts" && /caricament/i.test(messaggio)) return "too_many_uploads";
  return codiceErrore(codice, status);
}

export type EsitoArea<T> = { ok: true; data: T } | { ok: false; code: CodiceErrore; n?: number };

const daErrore = (e: unknown): { ok: false; code: CodiceErrore } => {
  if (e instanceof WerentApiError) return { ok: false, code: codiceErrore(e.code, e.status) };
  console.error("area", e);
  return { ok: false, code: "unreachable" };
};

/* ------------------------------------------------------------------ sessione nel cookie */

const sessione = createServerOnlyFn((): string | null => {
  try {
    const v = getCookie(COOKIE_AREA);
    return v && v.length >= 20 && v.length <= 400 ? v : null;
  } catch {
    return null;
  }
});

const togliSessione = createServerOnlyFn(() => {
  try {
    deleteCookie(COOKIE_AREA, { path: "/", secure: true, httpOnly: true, sameSite: "lax" });
  } catch {
    // fuori da una richiesta (prove): niente da togliere
  }
});

/** La sessione del gestionale va solo nel cookie HttpOnly: la funzione non la restituisce mai al browser. */
const salvaSessione = createServerOnlyFn((s: unknown): boolean => {
  if (typeof s !== "string" || s.length < 20 || s.length > 400) return false;
  setCookie(COOKIE_AREA, s, { path: "/", httpOnly: true, secure: true, sameSite: "lax", maxAge: GIORNI_SESSIONE * 86_400 });
  return true;
});

/**
 * Chiamata con la sessione: senza cookie o con la sessione scaduta per il gestionale → `member_auth` e cookie tolto.
 * (gestionale 1.0.261) `409 account_changed`: l'account è cambiato durante la chiamata e la sessione potrebbe essere stata
 * chiusa. Si chiede subito al gestionale: se non vale più si torna all'accesso, altrimenti la pagina dice di riprovare.
 */
async function conToken<T>(fn: (token: string) => Promise<T>): Promise<EsitoArea<T>> {
  const token = sessione();
  if (!token) return { ok: false, code: "member_auth" };
  try {
    return { ok: true, data: await fn(token) };
  } catch (e) {
    if (e instanceof WerentApiError && (e.code === "member_auth" || (e.code === "account_changed" && (await sessioneChiusa(token))))) {
      togliSessione();
      return { ok: false, code: "member_auth" };
    }
    return daErrore(e);
  }
}

export const conSessione = createServerOnlyFn(conToken) as typeof conToken;

/** Vero solo se il gestionale dice che la sessione non vale più: se non risponde la sessione resta. */
async function sessioneChiusa(token: string): Promise<boolean> {
  try {
    await werentApi("GET", "/member/me", undefined, { "x-member-token": token });
    return false;
  } catch (e) {
    return e instanceof WerentApiError && e.code === "member_auth";
  }
}

/** Per le rotte del server (caricamento dei file, PDF): la sessione dal cookie della richiesta. */
export function sessioneDaRichiesta(request: Request): string | null {
  const cookie = request.headers.get("cookie") ?? "";
  for (const pezzo of cookie.split(";")) {
    const [k, ...v] = pezzo.trim().split("=");
    if (k === COOKIE_AREA) {
      const s = decodeURIComponent(v.join("="));
      return s.length >= 20 && s.length <= 400 ? s : null;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ schemi comuni */

const emailCampo = z.string().trim().toLowerCase().email().max(200);
/**
 * (revisione del 15/12/2026, B2) Stesso controllo del server anche nel modulo: con uno più largo un indirizzo sbagliato
 * partiva e tornava come «non riusciamo a raggiungere il sistema».
 */
export const emailValida = (v: string): boolean => emailCampo.safeParse(v).success;
const codiceCampo = z.string().trim().regex(/^\d{6}$/);
const gettoneTurnstile = z.string().max(4096).nullish();
const trappola = z.string().max(200).nullish();
/** Regola del gestionale: almeno 12 caratteri e non uguale all'email (il gestionale la ricontrolla: `weak_password`). */
export const PASSWORD_MIN = 12;
const passwordNuova = z.string().min(PASSWORD_MIN).max(200);
export function passwordDebole(password: string, email?: string | null): boolean {
  return password.length < PASSWORD_MIN || (!!email && password.trim().toLowerCase() === email.trim().toLowerCase());
}

/** Limite del sito per visitatore, oltre a quelli del gestionale (per visitatore e per email). */
export const troppe = createServerOnlyFn((scopo: string, max: number) => !allow(`area-${scopo}`, clientIp(), max, 15 * 60_000));

/* ------------------------------------------------------------------ 1. codice via email */

/** Codice di 6 cifre per entrare (o per una password nuova). Risposta sempre uguale: non dice se l'email è registrata. */
export const areaChiediCodice = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        email: emailCampo,
        lang: z.enum(CODICI_LINGUA).default("it"),
        purpose: z.enum(["accesso", "password"]).default("accesso"),
        turnstileToken: gettoneTurnstile,
        website: trappola,
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<EsitoArea<{ sent: true }>> => {
    if (troppe("codice", 10)) return { ok: false, code: "too_many_requests" };
    if (data.website) return { ok: true, data: { sent: true } };
    try {
      await werentApi("POST", "/member/codice", {
        email: data.email,
        lang: data.lang,
        purpose: data.purpose,
        ...(data.turnstileToken ? { turnstileToken: data.turnstileToken } : {}),
      });
      return { ok: true, data: { sent: true } };
    } catch (e) {
      return daErrore(e);
    }
  });

export const areaVerificaCodice = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ email: emailCampo, code: codiceCampo }).parse(input))
  .handler(async ({ data }): Promise<EsitoArea<{ entrato: true }>> => {
    if (troppe("verifica", 20)) return { ok: false, code: "too_many_requests" };
    try {
      const r = await werentApi<{ session?: unknown }>("POST", "/member/codice/verifica", data);
      return salvaSessione(r?.session) ? { ok: true, data: { entrato: true } } : { ok: false, code: "unreachable" };
    } catch (e) {
      return daErrore(e);
    }
  });

/* ------------------------------------------------------------------ 2. password */

export const areaAccediPassword = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ email: emailCampo, password: z.string().min(1).max(200), turnstileToken: gettoneTurnstile, website: trappola }).parse(input),
  )
  .handler(async ({ data }): Promise<EsitoArea<{ entrato: true }>> => {
    if (troppe("password", 10)) return { ok: false, code: "too_many_requests" };
    // Programma automatico: la stessa risposta di una password sbagliata, niente al gestionale.
    if (data.website) return { ok: false, code: "invalid_credentials" };
    try {
      const r = await werentApi<{ session?: unknown }>("POST", "/member/password/login", {
        email: data.email,
        password: data.password,
        ...(data.turnstileToken ? { turnstileToken: data.turnstileToken } : {}),
      });
      return salvaSessione(r?.session) ? { ok: true, data: { entrato: true } } : { ok: false, code: "unreachable" };
    } catch (e) {
      return daErrore(e);
    }
  });

/** Password dimenticata: codice con `purpose: "password"` (areaChiediCodice), poi qui codice e password nuova. */
export const areaReimpostaPassword = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ email: emailCampo, code: codiceCampo, password: passwordNuova }).parse(input))
  .handler(async ({ data }): Promise<EsitoArea<{ entrato: true }>> => {
    if (troppe("verifica", 20)) return { ok: false, code: "too_many_requests" };
    try {
      const r = await werentApi<{ session?: unknown }>("POST", "/member/password/reimposta", data);
      return salvaSessione(r?.session) ? { ok: true, data: { entrato: true } } : { ok: false, code: "unreachable" };
    } catch (e) {
      return daErrore(e);
    }
  });

/**
 * Impostare o cambiare la password da dentro l'area: il gestionale chiude tutte le sessioni e ne dà una nuova. (revisione
 * del 15/12/2026, B1) Se la sessione nuova non arriva o non è valida, la password è cambiata ma quella del cookie non vale
 * più: si toglie e la pagina chiede di rientrare (`rientra`).
 */
export const areaImpostaPassword = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ password: passwordNuova, currentPassword: z.string().min(1).max(200).nullish() }).parse(input))
  .handler(async ({ data }) =>
    conSessione(async (token) => {
      const r = await werentApi<{ session?: unknown }>("POST", "/member/password", { password: data.password, ...(data.currentPassword ? { currentPassword: data.currentPassword } : {}) }, { "x-member-token": token });
      const entrato = salvaSessione(r?.session);
      if (!entrato) togliSessione();
      return { cambiata: true as const, rientra: !entrato };
    }),
  );

export const areaMetodi = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token): Promise<AreaMetodi> => {
    const r = await werentApi<Record<string, unknown>>("GET", "/member/metodi", undefined, { "x-member-token": token });
    const pw = (r["password"] ?? {}) as Record<string, unknown>;
    return {
      email: typeof r["email"] === "string" ? r["email"] : "",
      password: { set: pw["set"] === true, setAt: typeof pw["setAt"] === "string" ? pw["setAt"] : null },
      passkeys: typeof r["passkeys"] === "number" ? r["passkeys"] : 0,
      passkeysAvailable: r["passkeysAvailable"] === true,
    };
  }),
);

/* ------------------------------------------------------------------ 3. passkey */

/**
 * Opzioni e risposte WebAuthn passano così come sono tra il browser e il gestionale (forma JSON di SimpleWebAuthn): il
 * sito non le interpreta. Finché il gestionale non le accende rispondono 503 `passkeys_unavailable`.
 */
export type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
export type OpzioniWebAuthn = { [k: string]: Json };
const rispostaWebAuthn = z.record(z.string(), z.unknown()).refine((v) => JSON.stringify(v).length <= 20_000);

export const areaPasskeyOpzioniAccesso = createServerFn({ method: "POST" }).handler(async (): Promise<EsitoArea<{ options: OpzioniWebAuthn }>> => {
  if (troppe("passkey", 20)) return { ok: false, code: "too_many_requests" };
  try {
    const r = await werentApi<{ options?: OpzioniWebAuthn }>("POST", "/member/passkey/accesso/opzioni", {});
    return r?.options ? { ok: true, data: { options: r.options } } : { ok: false, code: "unreachable" };
  } catch (e) {
    return daErrore(e);
  }
});

export const areaPasskeyAccedi = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ response: rispostaWebAuthn }).parse(input))
  .handler(async ({ data }): Promise<EsitoArea<{ entrato: true }>> => {
    if (troppe("passkey", 20)) return { ok: false, code: "too_many_requests" };
    try {
      const r = await werentApi<{ session?: unknown }>("POST", "/member/passkey/accesso", { response: data.response });
      return salvaSessione(r?.session) ? { ok: true, data: { entrato: true } } : { ok: false, code: "unreachable" };
    } catch (e) {
      return daErrore(e);
    }
  });

export const areaPasskeyOpzioniRegistrazione = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token) => {
    const r = await werentApi<{ options?: OpzioniWebAuthn }>("POST", "/member/passkey/registrazione/opzioni", {}, { "x-member-token": token });
    if (!r?.options) throw new WerentApiError(503, "unreachable", "Risposta senza opzioni");
    return { options: r.options };
  }),
);

export const areaPasskeyRegistra = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ response: rispostaWebAuthn, name: z.string().trim().max(60).nullish() }).parse(input))
  .handler(async ({ data }) =>
    conSessione(async (token) => {
      await werentApi("POST", "/member/passkey/registrazione", { response: data.response, ...(data.name ? { name: data.name } : {}) }, { "x-member-token": token });
      return { registrata: true as const };
    }),
  );

export const areaPasskeyElenco = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token): Promise<AreaPasskey[]> => {
    const r = await werentApi<{ passkeys?: Record<string, unknown>[] }>("GET", "/member/passkey", undefined, { "x-member-token": token });
    return (r?.passkeys ?? [])
      .filter((p) => typeof p["id"] === "string" && !p["revokedAt"])
      .map((p) => ({
        id: String(p["id"]),
        name: typeof p["name"] === "string" ? p["name"] : null,
        createdAt: String(p["createdAt"] ?? ""),
        lastUsedAt: typeof p["lastUsedAt"] === "string" ? p["lastUsedAt"] : null,
      }));
  }),
);

export const areaPasskeyTogli = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) =>
    conSessione(async (token) => {
      await werentApi("DELETE", `/member/passkey/${data.id}`, undefined, { "x-member-token": token });
      return { tolta: true as const };
    }),
  );

/* ------------------------------------------------------------------ 4. registrazione */

export const areaRegistrati = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        email: emailCampo,
        firstName: z.string().trim().min(1).max(80),
        lastName: z.string().trim().min(1).max(80),
        lang: z.enum(CODICI_LINGUA).default("it"),
        acceptPrivacy: z.literal(true),
        marketingConsent: z.boolean().default(false).transform((v) => consensoDaMandare(v)),
        turnstileToken: gettoneTurnstile,
        website: trappola,
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<EsitoArea<{ sent: true }>> => {
    if (troppe("registrazione", 10)) return { ok: false, code: "too_many_requests" };
    const { website, turnstileToken, ...campi } = data;
    if (website) return { ok: true, data: { sent: true } };
    try {
      await werentApi("POST", "/member/registrazione", { ...campi, ...(turnstileToken ? { turnstileToken } : {}) });
      return { ok: true, data: { sent: true } };
    } catch (e) {
      return daErrore(e);
    }
  });

/** Verifica dell'email: il cliente nasce qui. Con la chiave dell'anteprima nessuna scheda e nessuna sessione. */
export const areaRegistratiVerifica = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ email: emailCampo, code: codiceCampo }).parse(input))
  .handler(async ({ data }): Promise<EsitoArea<{ created: boolean; siteTest: boolean; entrato: boolean }>> => {
    if (troppe("verifica", 20)) return { ok: false, code: "too_many_requests" };
    try {
      const r = await werentApi<{ created?: boolean; siteTest?: boolean; session?: unknown }>("POST", "/member/registrazione/verifica", data);
      const entrato = salvaSessione(r?.session);
      return { ok: true, data: { created: r?.created === true, siteTest: r?.siteTest === true, entrato } };
    } catch (e) {
      return daErrore(e);
    }
  });

/* ------------------------------------------------------------------ 5. profilo */

const s = (v: unknown) => (typeof v === "string" ? v : null);
function pulisciProfilo(r: Record<string, unknown>): AreaProfilo {
  const a = (r["address"] ?? {}) as Record<string, unknown>;
  const c = (r["consents"] ?? {}) as Record<string, unknown>;
  return {
    kind: s(r["kind"]) ?? "privato",
    firstName: s(r["firstName"]),
    lastName: s(r["lastName"]),
    companyName: s(r["companyName"]),
    email: s(r["email"]),
    phone: s(r["phone"]),
    language: s(r["language"]),
    address: { line: s(a["line"]), postalCode: s(a["postalCode"]), city: s(a["city"]), province: s(a["province"]), country: s(a["country"]) },
    consents: { privacyNoticeAt: s(c["privacyNoticeAt"]), marketing: c["marketing"] === true, marketingConsentAt: s(c["marketingConsentAt"]) },
    lockedFields: Array.isArray(r["lockedFields"]) ? r["lockedFields"].filter((x): x is string => typeof x === "string") : [],
  };
}

export const areaProfilo = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token) => pulisciProfilo(await werentApi<Record<string, unknown>>("GET", "/member/profilo", undefined, { "x-member-token": token }))),
);

/** Solo i campi che il gestionale lascia cambiare (ogni altro campo darebbe 422). Vuoto = togli il dato (null). */
const vuotoNull = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v ? v : null));
export const schemaProfilo = z
  .object({
    phone: z.string().trim().max(40).nullable().transform((v) => (v ? v : null)).refine((v) => v === null || v.length >= 5, "phone"),
    language: z.enum(CODICI_LINGUA),
    addressLine: vuotoNull(200),
    postalCode: vuotoNull(20),
    city: vuotoNull(80),
    province: vuotoNull(40),
    country: z.string().trim().regex(/^[A-Za-z]{2}$/).transform((v) => v.toUpperCase()),
    marketingConsent: z.boolean(),
  })
  .partial()
  .strict();
export type ModificaProfilo = z.input<typeof schemaProfilo>;

/** Con l'interruttore spento il consenso si può solo togliere. */
function senzaNuovoConsenso(data: z.output<typeof schemaProfilo>) {
  if (!data.marketingConsent || consensoDaMandare(true)) return data;
  const { marketingConsent: _tolto, ...resto } = data;
  return resto;
}

export const areaProfiloSalva = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => schemaProfilo.parse(input))
  .handler(async ({ data }) =>
    conSessione(async (token) => pulisciProfilo(await werentApi<Record<string, unknown>>("PATCH", "/member/profilo", senzaNuovoConsenso(data), { "x-member-token": token }))),
  );

/* ------------------------------------------------------------------ 6. documenti */

export const areaDocumenti = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token): Promise<AreaDocumento[]> => {
    const r = await werentApi<{ documents?: Record<string, unknown>[] }>("GET", "/member/documenti", undefined, { "x-member-token": token });
    return (r?.documents ?? []).map((d) => ({
      id: String(d["id"] ?? ""),
      kind: String(d["kind"] ?? ""),
      status: d["status"] === "verificato" ? "verificato" : "da_verificare",
      uploadedAt: String(d["uploadedAt"] ?? ""),
      via: s(d["via"]),
    }));
  }),
);

/** Ultimo documento caricato per ogni tipo (il più recente vale). */
export function ultimoPerTipo<T extends { kind: string; uploadedAt: string }>(docs: readonly T[]): Partial<Record<TipoDocumento, T>> {
  const out: Partial<Record<TipoDocumento, T>> = {};
  for (const d of docs) {
    if (!(TIPI_DOCUMENTO as readonly string[]).includes(d.kind)) continue;
    const k = d.kind as TipoDocumento;
    const prima = out[k];
    if (!prima || d.uploadedAt > prima.uploadedAt) out[k] = d;
  }
  return out;
}

/* ------------------------------------------------------------------ noleggi, fatture, me, uscita */

/**
 * Link del gestionale («Gestisci» e check-in, con il gettone a tempo) → numero e gettone. Il gestionale scrive il link con
 * il `site_url` della chiave e senza lingua: la pagina lo ricostruisce nella sua lingua e sul suo dominio (anteprima
 * compresa). Solo i due percorsi attesi; il resto si scarta.
 */
export function linkSito(url: unknown, tipo: "prenotazione" | "checkin"): LinkSito | null {
  if (typeof url !== "string" || url.length > 600) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const m = new RegExp(`^(?:/[a-z]{2})?/${tipo}/([A-Za-z0-9-]{4,40})$`).exec(decodeURIComponent(u.pathname));
  const t = u.searchParams.get("t");
  if (!m || !t || !/^[A-Za-z0-9._~-]{10,200}$/.test(t)) return null;
  return { code: m[1]!.toUpperCase(), t };
}

export function pulisciNoleggio(r: Record<string, unknown>): AreaNoleggio {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    code: String(r["code"] ?? ""),
    status: String(r["status"] ?? ""),
    pickupAt: String(r["pickupAt"] ?? ""),
    returnAt: String(r["returnAt"] ?? ""),
    totalCents: n(r["totalCents"]),
    days: n(r["days"]),
    pickupBranchName: s(r["pickupBranchName"]) ?? s(r["branchName"]),
    returnBranchName: s(r["returnBranchName"]),
    categoryName: s(r["categoryName"]),
    gestisci: linkSito(r["manageUrl"], "prenotazione"),
    checkin: linkSito(r["checkinUrl"], "checkin"),
  };
}

export const areaMe = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token): Promise<AreaMe> => {
    const r = await werentApi<Record<string, unknown>>("GET", "/member/me", undefined, { "x-member-token": token });
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
    return { name: s(r["name"]) ?? "", email: s(r["email"]) ?? "", level: s(r["level"]), label: s(r["label"]), daysThisYear: n(r["daysThisYear"]), daysLastYear: n(r["daysLastYear"]) };
  }),
);

export const areaNoleggi = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ lang: z.enum(CODICI_LINGUA).default("it") }).parse(input ?? {}))
  .handler(async ({ data }) =>
    conSessione(async (token) => {
      const r = await werentApi<{ rentals?: Record<string, unknown>[] }>("GET", `/member/rentals?lang=${data.lang}`, undefined, { "x-member-token": token });
      return (r?.rentals ?? []).map(pulisciNoleggio);
    }),
  );

export const areaFatture = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token) => (await werentApi<{ invoices: AreaFattura[] }>("GET", "/member/invoices", undefined, { "x-member-token": token })).invoices ?? []),
);

/**
 * Uscita: il cookie di questo dispositivo si toglie sempre; `ovunque` è vero solo se il gestionale ha confermato di aver
 * chiuso tutte le sessioni. (revisione del 15/12/2026, M5) Prima si diceva «su tutti i dispositivi» anche quando il
 * gestionale non aveva risposto o la sessione era già scaduta.
 */
export const areaEsci = createServerFn({ method: "POST" }).handler(async (): Promise<{ ok: true; data: { ovunque: boolean } }> => {
  const token = sessione();
  togliSessione();
  if (!token) return { ok: true, data: { ovunque: false } };
  try {
    await werentApi("POST", "/member/logout", undefined, { "x-member-token": token });
    return { ok: true, data: { ovunque: true } };
  } catch (e) {
    console.warn("area: uscita non confermata dal gestionale", e instanceof WerentApiError ? e.code : "errore");
    return { ok: true, data: { ovunque: false } };
  }
});

/* ------------------------------------------------------------------ vecchio link per email (resta per i link già mandati) */

/** Scambio del codice del link con la sessione, solo dopo il clic su «Entra». */
export const areaAttiva = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ token: z.string().trim().min(20).max(300) }).parse(input))
  .handler(async ({ data }): Promise<{ ok: true; data: { entrato: true } } | { ok: false; code: "invalid_link" | "too_many_requests" | "unreachable" }> => {
    if (!allow("area-attiva", clientIp(), 10, 10 * 60_000)) return { ok: false, code: "too_many_requests" };
    try {
      const r = await werentApi<{ session?: unknown }>("POST", "/member/activate", { token: data.token });
      return salvaSessione(r?.session) ? { ok: true, data: { entrato: true } } : { ok: false, code: "unreachable" };
    } catch (e) {
      if (e instanceof WerentApiError && (e.status === 404 || e.status === 400 || e.status === 422)) return { ok: false, code: "invalid_link" };
      if (e instanceof WerentApiError && e.status === 429) return { ok: false, code: "too_many_requests" };
      return { ok: false, code: "unreachable" };
    }
  });

/* ------------------------------------------------------------------ stato dei noleggi (per la pagina) */

/** Gruppi della pagina «Le mie prenotazioni», dallo stato del gestionale (mai dalle date, che non dicono se è stato ritirato). */
export function gruppoNoleggio(status: string): "prossimi" | "passati" | "annullati" {
  // Stati del gestionale (packages/domain/src/enums.ts): aperta, confermata, in_corso, rientrata, chiusa, annullata, no_show.
  if (status === "annullata" || status === "no_show") return "annullati";
  if (status === "chiusa" || status === "rientrata") return "passati";
  return "prossimi";
}

/** (revisione del 15/12/2026) Numero «Noleggi» della testata: quelli in corso e conclusi, non gli annullati né i futuri. */
export function noleggiFatti(noleggi: readonly { status: string }[]): number {
  return noleggi.filter((r) => r.status === "in_corso" || gruppoNoleggio(r.status) === "passati").length;
}
