/**
 * Check-in online (pacchetto P11) collegato al gestionale 1.0.259 (API-SITO §3quinquies punto 9; decisioni del
 * responsabile del 14/12/2026). Si apre con il gettone del link di gestione della prenotazione (`t`, lo stesso
 * dell'email di conferma). Tre passi: dati dei conducenti, foto dei documenti (le carica la rotta
 * /api/sito/checkin/$code/documenti), presa visione e accettazione delle condizioni in vigore (testo e versione dal
 * gestionale). Il contratto NON si firma online: si firma al banco (`contractSignedAtDesk`).
 */
import { dichiarazioneMostrata } from "@/lib/sito/consenso-marketing";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { CODICI_LINGUA } from "@/i18n/lingue";
import { allow, clientIp } from "@/lib/antispam.server";
import { WerentApiError, werentApi } from "@/lib/werent-api.server";

import { codiceErrore, type EsitoArea } from "./area";

export type CheckinDocumento = { id: string; kind: string; status: "da_verificare" | "verificato"; uploadedAt: string };
export type CheckinConducente = {
  n: number;
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  /** Numeri mascherati dal gestionale (•••123): servono solo a riconoscerli. */
  licenseNumber: string | null;
  licenseCountry: string | null;
  licenseExpiresOn: string | null;
  idDocumentType: string | null;
  idDocumentNumber: string | null;
  idDocumentExpiresOn: string | null;
  /** Nomi dei dati facoltativi già salvati nel gestionale (mai i valori): un vuoto non li cancella. */
  saved: string[];
  documents: CheckinDocumento[];
};
export type CheckinDichiarazione = { key: string; title: string; text: string; required: boolean };
export type CheckinStato = {
  code: string;
  status: string;
  pickupAt: string;
  returnAt: string;
  pickupBranchName: string | null;
  categoryName: string | null;
  open: boolean;
  closedReason: string | null;
  /** (gestionale 1.0.268) Codice da tradurre; prima c'è solo la frase italiana. */
  closedReasonCode: string | null;
  maxDrivers: number;
  steps: { dati: boolean; documenti: boolean; firma: boolean };
  completed: boolean;
  verified: boolean;
  drivers: CheckinConducente[];
  terms: { code: string; version: string; title: string; body: string; declarations: CheckinDichiarazione[] } | null;
  signature: { signedAt: string; name: string | null; termsVersion: string | null } | null;
  contractSignedAtDesk: boolean;
  warnings: string[];
};

/** Tipi di documento d'identità del gestionale (labels.ts, ID_DOCUMENT_TYPES): si mandano così, la pagina li traduce. */
export const TIPI_DOCUMENTO_IDENTITA = ["Carta d'identità", "Carta d'identità elettronica", "Passaporto", "Patente di guida", "Permesso di soggiorno"] as const;

/** Testo del check-in chiuso: dal codice; senza (gestionale prima della 1.0.268) la frase italiana o il testo generale. */
export function perCheChiuso(st: Pick<CheckinStato, "closedReason" | "closedReasonCode">, lingua: string): { chiave: string } | { testo: string } {
  if (["stato", "consegnata", "iniziata"].includes(st.closedReasonCode ?? "")) return { chiave: `sito.checkin.chiuso.${st.closedReasonCode}` };
  return lingua === "it" && st.closedReason ? { testo: st.closedReason } : { chiave: "sito.errori.checkin_closed" };
}

const s = (v: unknown) => (typeof v === "string" ? v : null);
export function pulisciCheckin(r: Record<string, unknown>): CheckinStato {
  const st = (r["steps"] ?? {}) as Record<string, unknown>;
  const terms = r["terms"] as Record<string, unknown> | null | undefined;
  const firma = r["signature"] as Record<string, unknown> | null | undefined;
  const drivers = Array.isArray(r["drivers"]) ? (r["drivers"] as Record<string, unknown>[]) : [];
  return {
    code: String(r["code"] ?? ""),
    status: String(r["status"] ?? ""),
    pickupAt: String(r["pickupAt"] ?? ""),
    returnAt: String(r["returnAt"] ?? ""),
    pickupBranchName: s(r["pickupBranchName"]),
    categoryName: s(r["categoryName"]),
    open: r["open"] === true,
    closedReason: s(r["closedReason"]),
    closedReasonCode: s(r["closedReasonCode"]),
    maxDrivers: typeof r["maxDrivers"] === "number" ? Math.max(1, Math.min(9, Math.floor(r["maxDrivers"]))) : 1,
    steps: { dati: st["dati"] === true, documenti: st["documenti"] === true, firma: st["firma"] === true },
    completed: r["completed"] === true,
    verified: r["verified"] === true,
    drivers: drivers
      .filter((d) => typeof d["n"] === "number")
      .map((d) => ({
        n: d["n"] as number,
        firstName: s(d["firstName"]),
        lastName: s(d["lastName"]),
        birthDate: s(d["birthDate"]),
        licenseNumber: s(d["licenseNumber"]),
        licenseCountry: s(d["licenseCountry"]),
        licenseExpiresOn: s(d["licenseExpiresOn"]),
        idDocumentType: s(d["idDocumentType"]),
        idDocumentNumber: s(d["idDocumentNumber"]),
        idDocumentExpiresOn: s(d["idDocumentExpiresOn"]),
        saved: Array.isArray(d["saved"]) ? d["saved"].filter((x): x is string => typeof x === "string") : [],
        documents: (Array.isArray(d["documents"]) ? (d["documents"] as Record<string, unknown>[]) : []).map((x) => ({
          id: String(x["id"] ?? ""),
          kind: String(x["kind"] ?? ""),
          status: x["status"] === "verificato" ? ("verificato" as const) : ("da_verificare" as const),
          uploadedAt: String(x["uploadedAt"] ?? ""),
        })),
      }))
      .sort((a, b) => a.n - b.n),
    terms:
      terms && typeof terms["body"] === "string"
        ? {
            code: String(terms["code"] ?? ""),
            version: String(terms["version"] ?? ""),
            title: String(terms["title"] ?? ""),
            body: terms["body"],
            declarations: (Array.isArray(terms["declarations"]) ? (terms["declarations"] as Record<string, unknown>[]) : [])
              .filter((d) => typeof d["key"] === "string")
              .map((d) => ({ key: String(d["key"]), title: String(d["title"] ?? ""), text: String(d["text"] ?? ""), required: d["required"] !== false }))
              .filter((d) => dichiarazioneMostrata(d)),
          }
        : null,
    signature: firma && typeof firma["signedAt"] === "string" ? { signedAt: firma["signedAt"], name: s(firma["name"]), termsVersion: s(firma["termsVersion"]) } : null,
    contractSignedAtDesk: r["contractSignedAtDesk"] !== false,
    warnings: Array.isArray(r["warnings"]) ? r["warnings"].filter((x): x is string => typeof x === "string") : [],
  };
}

/**
 * (gestionale 1.0.260) Cosa deve rifare il cliente dopo aver salvato un conducente: le foto (cambiati numero o scadenza
 * di patente o documento) e l'accettazione delle condizioni (cambiato qualunque dato, o un conducente in più).
 */
export function cosaRifare(prima: Pick<CheckinStato, "steps">, dopo: Pick<CheckinStato, "steps">): { foto: boolean; firma: boolean } | null {
  const foto = prima.steps.documenti && !dopo.steps.documenti;
  const firma = prima.steps.firma && !dopo.steps.firma;
  return foto || firma ? { foto, firma } : null;
}

/**
 * Posto rimasto vuoto dopo un salvataggio: il gestionale non tiene la stessa persona in due posti, quindi chi scrive il
 * conducente principale anche come aggiuntivo lo sposta e il principale sparisce senza avviso (prova col gestionale vero,
 * 16/12/2026). Torna il posto rimasto vuoto, o null.
 */
export function postoLiberato(prima: Pick<CheckinStato, "drivers">, dopo: Pick<CheckinStato, "drivers">): number | null {
  return prima.drivers.find((d) => !dopo.drivers.some((x) => x.n === d.n))?.n ?? null;
}

/**
 * Avviso dopo che un posto si è liberato: manca il conducente principale, e va reinserito, oppure il doppione era un
 * aggiuntivo e non c'è niente da rifare. Null quando il posto è di nuovo pieno.
 */
export function avvisoPosto(liberato: number | null, st: Pick<CheckinStato, "drivers">): "manca_principale" | "doppione" | null {
  if (liberato === null || st.drivers.some((d) => d.n === liberato)) return null;
  return liberato === 1 ? "manca_principale" : "doppione";
}

/** Passo da mostrare: il primo non fatto. Senza condizioni pubblicate (`terms` null) l'accettazione si fa al banco. */
export function passoAttivo(st: Pick<CheckinStato, "steps"> & Partial<Pick<CheckinStato, "terms">>): "dati" | "documenti" | "firma" | "fatto" {
  if (!st.steps.dati) return "dati";
  if (!st.steps.documenti) return "documenti";
  if (!st.steps.firma && st.terms !== null) return "firma";
  return "fatto";
}

/**
 * Campo facoltativo «già salvato», da dire accanto al campo vuoto. Con un'altra data di nascita il posto passa a un'altra
 * persona e i dati salvati non sono i suoi.
 */
export function giaSalvato(iniziale: Pick<CheckinConducente, "saved" | "birthDate"> | undefined, valori: Record<string, string>, campo: string): boolean {
  return !!iniziale && iniziale.saved.includes(campo) && !valori[campo]?.trim() && valori["birthDate"] === (iniziale.birthDate ?? "");
}

/**
 * (revisione del 15/12/2026, B4) Gettone del check-in: dal link, poi quello già letto, poi dalla memoria della scheda, per la
 * stessa prenotazione. Togliere il gettone dall'indirizzo fa rileggere la pagina senza `t`: se la memoria della scheda non
 * c'è (navigazione privata rigida) quello già letto non si deve perdere.
 */
export function gettoneCheckin(dalLink: string | null | undefined, inMemoria: string | null, giaLetto: string | null): string | null {
  const g = dalLink || giaLetto || inMemoria;
  return g && /^[A-Za-z0-9._~-]{10,64}$/.test(g) ? g : null;
}

const codice = z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{4,40}$/);
const gettone = z.string().regex(/^[A-Za-z0-9._~-]{10,64}$/);
const giorno = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const facoltativo = (max: number) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));

/**
 * Numero da mettere nel testo dell'errore di un conducente: il posto dove la persona c'è già (`details.n`), o l'età minima
 * della categoria, che il gestionale scrive solo nel messaggio («almeno 23 anni»).
 */
export function numeroErroreConducente(codice: string, messaggio: string, dettagli: Record<string, unknown> | null): number | undefined {
  const n = codice === "driver_duplicate" ? dettagli?.["n"] : codice === "driver_age_category" ? Number(/(\d{2})\s+anni/.exec(messaggio)?.[1]) : undefined;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : undefined;
}

const errore = (e: unknown): { ok: false; code: ReturnType<typeof codiceErrore> } => {
  if (e instanceof WerentApiError) return { ok: false, code: codiceErrore(e.code, e.status) };
  console.error("checkin", e);
  return { ok: false, code: "unreachable" };
};
const troppe = () => !allow("checkin", clientIp(), 60, 15 * 60_000);

export const checkinLeggi = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ code: codice, t: gettone, lang: z.enum(CODICI_LINGUA).default("it") }).parse(input))
  .handler(async ({ data }): Promise<EsitoArea<CheckinStato>> => {
    if (troppe()) return { ok: false, code: "too_many_requests" };
    try {
      const r = await werentApi<Record<string, unknown>>("GET", `/checkin/${encodeURIComponent(data.code)}?t=${encodeURIComponent(data.t)}&lang=${data.lang}`);
      return { ok: true, data: pulisciCheckin(r) };
    } catch (e) {
      return errore(e);
    }
  });

/** Stessi campi e limiti del gestionale (driverSchema di public-member.ts). */
export const schemaConducente = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  birthDate: giorno,
  birthPlace: facoltativo(80),
  nationality: facoltativo(60),
  email: z.string().trim().toLowerCase().email().max(200).nullish().or(z.literal("").transform(() => null)),
  phone: facoltativo(40),
  licenseNumber: z.string().trim().min(4).max(30),
  licenseCountry: z.string().trim().regex(/^[A-Za-z]{2}$/).transform((v) => v.toUpperCase()),
  licenseCategory: facoltativo(10),
  licenseIssuedBy: z.string().trim().min(2).max(80),
  licenseIssuedOn: giorno.nullish().or(z.literal("").transform(() => null)),
  licenseExpiresOn: giorno,
  idDocumentType: z.string().trim().min(2).max(40),
  idDocumentNumber: z.string().trim().min(4).max(30),
  idDocumentIssuedBy: facoltativo(80),
  idDocumentIssuedOn: giorno.nullish().or(z.literal("").transform(() => null)),
  idDocumentExpiresOn: giorno,
  residenceAddress: facoltativo(200),
  residenceCountry: facoltativo(60),
});
export type DatiConducente = z.input<typeof schemaConducente>;
/** Campi obbligatori (per i segni nel modulo e il controllo nel browser). */
export const CAMPI_OBBLIGATORI = ["firstName", "lastName", "birthDate", "licenseNumber", "licenseCountry", "licenseIssuedBy", "licenseExpiresOn", "idDocumentType", "idDocumentNumber", "idDocumentExpiresOn"] as const;

/** Campi sbagliati secondo lo schema (per segnarli nel modulo prima di mandarlo). */
export function campiConducenteSbagliati(d: Record<string, string>): string[] {
  const r = schemaConducente.safeParse(d);
  return r.success ? [] : [...new Set(r.error.issues.map((i) => String(i.path[0])))];
}

export const checkinSalvaConducente = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ code: codice, t: gettone, n: z.number().int().min(1).max(9), driver: schemaConducente }).parse(input))
  .handler(async ({ data }): Promise<EsitoArea<CheckinStato>> => {
    if (troppe()) return { ok: false, code: "too_many_requests" };
    try {
      const r = await werentApi<Record<string, unknown>>("PUT", `/checkin/${encodeURIComponent(data.code)}/conducenti/${data.n}`, { t: data.t, ...data.driver });
      return { ok: true, data: pulisciCheckin(r) };
    } catch (e) {
      const n = e instanceof WerentApiError ? numeroErroreConducente(e.code, e.message, e.dettagli) : undefined;
      return n === undefined ? errore(e) : { ...errore(e), n };
    }
  });

export const checkinFirma = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        code: codice,
        t: gettone,
        name: z.string().trim().min(3).max(160),
        accept: z.literal(true),
        acceptances: z.record(z.string().max(60), z.boolean()),
        userAgent: z.string().max(300).nullish(),
        // Versione mostrata al cliente: se intanto è cambiata il gestionale risponde 409 terms_changed.
        termsVersion: z.string().min(1).max(40),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<EsitoArea<CheckinStato>> => {
    if (troppe()) return { ok: false, code: "too_many_requests" };
    const { code, ...corpo } = data;
    try {
      const r = await werentApi<Record<string, unknown>>("POST", `/checkin/${encodeURIComponent(code)}/firma`, corpo);
      return { ok: true, data: pulisciCheckin(r) };
    } catch (e) {
      return errore(e);
    }
  });
