/**
 * Richieste dal sito (pacchetto P12): Aziende, Partner, Mensile, Lavora con noi, Contatti. Tutta la chiamata al
 * gestionale sta qui (`POST /api/public/v1/richieste`, API-SITO §3quater, 1.0.257): se il contratto cambia si cambia
 * solo questo file. Prima (P4) i moduli aprivano il programma di posta (mailto).
 *
 * - I dati si controllano due volte: nel browser (per dire subito cosa manca) e qui nel server del sito, con le stesse
 *   regole del gestionale, prima di mandarli.
 * - Turnstile: il gettone lo verifica il gestionale (chiave pubblica da `/config`); qui si passa e basta.
 * - Campo trappola: se arriva pieno è un programma; risposta di successo come le altre, senza chiamare il gestionale.
 * - Limite per visitatore anche qui (5 ogni 10 minuti, come il gestionale): il gestionale conta per visitatore grazie
 *   a `X-Werent-Visitor` (e `CF-Connecting-IP`), che werentApi manda sempre (gestionale 1.0.258).
 * - Gestionale che non risponde o errore interno: `unreachable`. La pagina mostra l'errore con booking@ e i campi
 *   restano scritti.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { CODICI_LINGUA } from "@/i18n/lingue";
import { allow, clientIp } from "@/lib/antispam.server";
import { WerentApiError, werentApi } from "@/lib/werent-api.server";

export const TIPI_RICHIESTA = ["aziende", "partner", "mensile", "lavoro", "contatti"] as const;
export type TipoRichiesta = (typeof TIPI_RICHIESTA)[number];

/** Partita IVA come la accetta il gestionale: prefisso del paese facoltativo, 8–13 lettere o cifre. */
export const RE_PIVA = /^[A-Za-z]{0,2}[0-9A-Za-z]{8,13}$/;
export const RE_SDI = /^[A-Za-z0-9]{7}$/;
export const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

const testo = (max: number) => z.string().trim().min(1).max(max);
const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));
const telefono = z.string().trim().min(5).max(40);
const comuni = {
  lang: z.enum(CODICI_LINGUA).default("it"),
  email: z.string().trim().toLowerCase().max(200).regex(RE_EMAIL),
  acceptPrivacy: z.literal(true),
  turnstileToken: z.string().max(4096).nullish(),
  /** Campo trappola: nel modulo ha un nome che i gestori di password non compilano. */
  website: z.string().max(200).nullish(),
};

/** Stesse regole del gestionale (packages/api/src/routes/public-site.ts, `requestSchema`). */
const unione = z.discriminatedUnion("kind", [
  z.object({
      kind: z.literal("aziende"),
      ...comuni,
      companyName: testo(200),
      vatNumber: z.string().trim().regex(RE_PIVA),
      sdiCode: z
        .string()
        .trim()
        .toUpperCase()
        .regex(RE_SDI)
        .nullish()
        .or(z.literal("").transform(() => null)),
      pec: z.string().trim().max(200).regex(RE_EMAIL).nullish().or(z.literal("").transform(() => null)),
      branchId: z.string().uuid(),
      contactName: testo(120),
      phone: telefono,
      rentalsPerMonth: testo(40),
      message: facoltativo(4000),
    }),
  z.object({ kind: z.literal("partner"), ...comuni, contactName: testo(120), activity: testo(200), phone: telefono, message: testo(4000) }),
  z.object({
    kind: z.literal("mensile"),
    ...comuni,
    branchId: z.string().uuid(),
    startDate: z.string().regex(RE_DATA),
    durationMonths: z.number().int().min(1).max(36),
    categoryId: z.string().uuid(),
    contactName: testo(120),
    phone: telefono,
    message: facoltativo(4000),
  }),
  z.object({ kind: z.literal("lavoro"), ...comuni, contactName: testo(120), phone: telefono, message: testo(4000) }),
  z.object({
    kind: z.literal("contatti"),
    ...comuni,
    contactName: testo(120),
    phone: telefono.nullish().or(z.literal("").transform(() => null)),
    branchId: z.string().uuid().nullish().or(z.literal("").transform(() => null)),
    message: testo(4000),
  }),
]);
/** Aziende: serve il codice SDI oppure la PEC (regola del gestionale). */
export const schemaRichiesta = unione.superRefine((b, ctx) => {
  if (b.kind === "aziende" && !b.sdiCode && !b.pec) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sdiCode"], message: "sdi_o_pec" });
});
export type DatiRichiesta = z.input<typeof schemaRichiesta>;

/** Esito per la pagina: `codice` è il numero della richiesta del gestionale (RS-…); null per il campo trappola. */
export type EsitoRichiesta =
  | { ok: true; codice: string | null; prova: boolean }
  | { ok: false; errore: "invalid_data" | "invalid_branch" | "invalid_category" | "turnstile_failed" | "too_many_attempts" | "unreachable" };

const ERRORI_NOTI = ["invalid_data", "invalid_branch", "invalid_category", "turnstile_failed", "too_many_attempts"] as const;

export const inviaRichiesta = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => input)
  .handler(async ({ data }): Promise<EsitoRichiesta> => {
    const letto = schemaRichiesta.safeParse(data);
    if (!letto.success) return { ok: false, errore: "invalid_data" };
    const { website, turnstileToken, ...campi } = letto.data;
    if (!allow("richieste", clientIp(), 5, 10 * 60_000)) return { ok: false, errore: "too_many_attempts" };
    // Programma automatico: stessa risposta di successo, niente al gestionale.
    if (website) return { ok: true, codice: null, prova: false };
    try {
      const r = await werentApi<{ ok: boolean; code?: string; siteTest?: boolean }>("POST", "/richieste", {
        ...campi,
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      return { ok: true, codice: typeof r?.code === "string" ? r.code : null, prova: r?.siteTest === true };
    } catch (e) {
      if (e instanceof WerentApiError) {
        const noto = (ERRORI_NOTI as readonly string[]).includes(e.code) ? (e.code as (typeof ERRORI_NOTI)[number]) : null;
        if (noto) return { ok: false, errore: noto };
        if (e.status === 429) return { ok: false, errore: "too_many_attempts" };
        if (e.status === 422) return { ok: false, errore: "invalid_data" };
      } else console.error("richieste", e);
      return { ok: false, errore: "unreachable" };
    }
  });
