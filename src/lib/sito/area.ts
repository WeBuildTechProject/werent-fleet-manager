/**
 * Area riservata dei clienti (pacchetto P8) sopra l'area WeRent First che il gestionale ha già (prompt 22.7,
 * `/api/public/v1/member/*`): accesso con il link per email, dati essenziali, noleggi, fatture, uscita.
 *
 * Come funziona l'accesso oggi (gestionale, scelta PROVVISORIA H-22-3): niente password; il cliente chiede il link
 * (`POST /member/access`, risposta sempre uguale), apre l'email e arriva su `/area-riservata?accesso=<codice>` (o
 * `?attiva=` per il benvenuto). Il codice vale una volta: la pagina lo scambia con `POST /member/activate` SOLO quando la
 * persona preme «Entra» (i programmi che controllano i link delle email aprono l'indirizzo ma non premono bottoni, e
 * consumerebbero il codice). La sessione (30 giorni) resta in un cookie HttpOnly del sito, mai leggibile dagli script
 * della pagina: al gestionale va nell'intestazione `x-member-token`.
 *
 * Mancano nel gestionale (contratti proposti in docs/differenze-demo-gestionale.md, «P8»): codice di 6 cifre via email,
 * password, passkey, registrazione aperta, profilo modificabile, documenti, PDF delle fatture. Le pagine li mostrano «in
 * arrivo», senza dati simulati.
 */
import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { z } from "zod";

import { CODICI_LINGUA } from "@/i18n/lingue";
import { allow, clientIp } from "@/lib/antispam.server";
import { WerentApiError, werentApi } from "@/lib/werent-api.server";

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
  /** Prossimo livello e vantaggi: il sito non li mostra (testi del gestionale); restano fuori dal tipo. */
};
export type AreaNoleggio = {
  code: string;
  status: string;
  pickupAt: string;
  returnAt: string;
  totalCents: number | null;
  days: number | null;
};
export type AreaFattura = { id: string; number: string; issueDate: string; totalCents: number; status: string };

export type EsitoArea<T> = { ok: true; data: T } | { ok: false; code: "member_auth" | "unreachable" | "invalid_link" | "too_many_requests" | "invalid" };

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

/** Chiamata con la sessione: senza cookie o con la sessione scaduta per il gestionale → `member_auth` e cookie tolto. */
async function conSessione<T>(fn: (token: string) => Promise<T>): Promise<EsitoArea<T>> {
  const token = sessione();
  if (!token) return { ok: false, code: "member_auth" };
  try {
    return { ok: true, data: await fn(token) };
  } catch (e) {
    if (e instanceof WerentApiError && (e.status === 401 || e.code === "member_auth")) {
      togliSessione();
      return { ok: false, code: "member_auth" };
    }
    if (!(e instanceof WerentApiError)) console.error("area", e);
    return { ok: false, code: "unreachable" };
  }
}

/** Richiesta del link di accesso: risposta sempre uguale (il gestionale non dice se l'email è registrata). */
export const areaChiediAccesso = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        email: z.string().trim().toLowerCase().email().max(200),
        lang: z.enum(CODICI_LINGUA).default("it"),
        website: z.string().max(200).nullish(),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<EsitoArea<{ sent: true }>> => {
    if (!allow("area-accesso", clientIp(), 5, 10 * 60_000)) return { ok: false, code: "too_many_requests" };
    if (data.website) return { ok: true, data: { sent: true } };
    try {
      await werentApi("POST", "/member/access", { email: data.email });
      return { ok: true, data: { sent: true } };
    } catch (e) {
      if (e instanceof WerentApiError && e.status === 429) return { ok: false, code: "too_many_requests" };
      if (e instanceof WerentApiError && e.status === 422) return { ok: false, code: "invalid" };
      return { ok: false, code: "unreachable" };
    }
  });

/** Scambio del codice del link con la sessione, solo dopo il clic su «Entra». */
export const areaAttiva = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ token: z.string().trim().min(20).max(300) }).parse(input))
  .handler(async ({ data }): Promise<EsitoArea<{ entrato: true }>> => {
    if (!allow("area-attiva", clientIp(), 10, 10 * 60_000)) return { ok: false, code: "too_many_requests" };
    try {
      const r = await werentApi<{ session: string }>("POST", "/member/activate", { token: data.token });
      if (!r?.session || typeof r.session !== "string") return { ok: false, code: "unreachable" };
      setCookie(COOKIE_AREA, r.session, {
        path: "/",
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        maxAge: GIORNI_SESSIONE * 86_400,
      });
      return { ok: true, data: { entrato: true } };
    } catch (e) {
      if (e instanceof WerentApiError && (e.status === 404 || e.status === 400 || e.status === 422)) return { ok: false, code: "invalid_link" };
      if (e instanceof WerentApiError && e.status === 429) return { ok: false, code: "too_many_requests" };
      return { ok: false, code: "unreachable" };
    }
  });

export const areaMe = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token): Promise<AreaMe> => {
    const r = await werentApi<Record<string, unknown>>("GET", "/member/me", undefined, { "x-member-token": token });
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
    const s = (v: unknown) => (typeof v === "string" ? v : null);
    return { name: s(r["name"]) ?? "", email: s(r["email"]) ?? "", level: s(r["level"]), label: s(r["label"]), daysThisYear: n(r["daysThisYear"]), daysLastYear: n(r["daysLastYear"]) };
  }),
);

export const areaNoleggi = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token) => (await werentApi<{ rentals: AreaNoleggio[] }>("GET", "/member/rentals", undefined, { "x-member-token": token })).rentals ?? []),
);

export const areaFatture = createServerFn({ method: "POST" }).handler(async () =>
  conSessione(async (token) => (await werentApi<{ invoices: AreaFattura[] }>("GET", "/member/invoices", undefined, { "x-member-token": token })).invoices ?? []),
);

/** Uscita: il gestionale invalida la sessione su tutti i dispositivi; il cookie si toglie comunque. */
export const areaEsci = createServerFn({ method: "POST" }).handler(async (): Promise<EsitoArea<{ uscito: true }>> => {
  const token = sessione();
  togliSessione();
  if (token) {
    try {
      await werentApi("POST", "/member/logout", undefined, { "x-member-token": token });
    } catch {
      // Sessione già scaduta o gestionale che non risponde: il cookie è tolto lo stesso.
    }
  }
  return { ok: true, data: { uscito: true } };
});

/* ------------------------------------------------------------------ stato dei noleggi (per la pagina) */

/** Gruppi della pagina «Le mie prenotazioni», dallo stato del gestionale (mai dalle date, che non dicono se è stato ritirato). */
export function gruppoNoleggio(status: string): "prossimi" | "passati" | "annullati" {
  // Stati del gestionale (packages/domain/src/enums.ts): aperta, confermata, in_corso, rientrata, chiusa, annullata, no_show.
  if (status === "annullata" || status === "no_show") return "annullati";
  if (status === "chiusa" || status === "rientrata") return "passati";
  return "prossimi";
}
