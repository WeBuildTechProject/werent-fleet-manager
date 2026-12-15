/**
 * Segnalazioni dall'area cliente (gestionale 1.0.264, API-SITO §3sexies punto 1). Ci sono solo se `GET /config` dice
 * `features.reports`; altrimenti, o con un gestionale più vecchio, la scheda resta quella informativa.
 *
 * Prima parte la segnalazione, poi le foto una per una (rotta /api/sito/area/segnalazioni): se una foto non passa la
 * segnalazione c'è già. Il 112 sta in cima alla pagina, prima del modulo, e di nuovo accanto a ogni errore.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { CODICI_LINGUA } from "@/i18n/lingue";
import { WerentApiError, werentApi } from "@/lib/werent-api.server";

import { conSessione, troppe, type AreaNoleggio, type EsitoArea } from "./area";
import { RE_CHIAVE_INVIO } from "./chiave-invio";

export const TIPI_SEGNALAZIONE = ["guasto", "incidente", "danno", "multa", "altro"] as const;
export type TipoSegnalazione = (typeof TIPI_SEGNALAZIONE)[number];
export const STATI_SEGNALAZIONE = ["ricevuta", "in_gestione", "chiusa"] as const;
export const MAX_FOTO = 8;
/** Quante delle foto appena scelte non entrano nel massimo. */
export const fotoEscluse = (giaScelte: number, nuove: number) => Math.max(0, giaScelte + nuove - MAX_FOTO);
export const RE_CODICE_SEGNALAZIONE = /^RS-[A-Za-z0-9-]{3,37}$/;

/** Domande che decidono l'urgenza: obbligatorie per il gestionale, il sito le fa solo quando servono. */
export const chiedeGuida = (t: TipoSegnalazione | "") => t === "guasto" || t === "incidente";
export const chiedeFeriti = (t: TipoSegnalazione | "") => t === "incidente";

export type Segnalazione = {
  code: string;
  type: string;
  reservationCode: string;
  status: string;
  urgent: boolean;
  photos: number;
  createdAt: string;
};
export type Segnalazioni = { accese: boolean; soccorso: string | null; elenco: Segnalazione[] };

/** Noleggi su cui si può segnalare: il gestionale rifiuta preventivi, annullati e no show. */
export function segnalabili(noleggi: AreaNoleggio[]): AreaNoleggio[] {
  return noleggi.filter((n) => !["preventivo", "annullata", "no_show", "in_attesa_pagamento"].includes(n.status));
}
/** Già scelto nel modulo: il noleggio in corso adesso, o l'unico che c'è. */
export function noleggioProposto(noleggi: AreaNoleggio[], adesso = Date.now()): string {
  const inCorso = noleggi.filter((n) => n.status === "in_corso" || (Date.parse(n.pickupAt) <= adesso && adesso <= Date.parse(n.returnAt)));
  return inCorso.length === 1 ? inCorso[0]!.code : noleggi.length === 1 ? noleggi[0]!.code : "";
}

const testo = (v: unknown) => (typeof v === "string" ? v : "");
function pulisci(r: Record<string, unknown>): Segnalazione {
  return {
    code: testo(r["code"]),
    type: testo(r["type"]),
    reservationCode: testo(r["reservationCode"]),
    status: testo(r["status"]),
    urgent: r["urgent"] === true,
    photos: typeof r["photos"] === "number" ? r["photos"] : 0,
    createdAt: testo(r["createdAt"]),
  };
}

export const areaSegnalazioni = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ lang: z.enum(CODICI_LINGUA).default("it") }).parse(input ?? {}))
  .handler(async ({ data }) =>
    conSessione(async (token): Promise<Segnalazioni> => {
      const r = await werentApi<{ enabled?: boolean; emergency?: { roadsidePhone?: unknown }; reports?: Record<string, unknown>[] }>(
        "GET",
        `/member/segnalazioni?lang=${data.lang}`,
        undefined,
        { "x-member-token": token },
      );
      return { accese: r?.enabled === true, soccorso: testo(r?.emergency?.roadsidePhone) || null, elenco: (r?.reports ?? []).map(pulisci) };
    }),
  );

const facoltativo = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);
export const schemaSegnalazione = z
  .object({
    reservationCode: z.string().trim().min(3).max(40),
    type: z.enum(TIPI_SEGNALAZIONE),
    message: z.string().trim().min(5).max(3000),
    vehicleDrivable: z.boolean().nullish(),
    injuries: z.boolean().nullish(),
    location: facoltativo(300),
    occurredAt: z.string().datetime({ offset: true }).nullish(),
    phone: facoltativo(40),
    lang: z.enum(CODICI_LINGUA).default("it"),
  })
  .refine((v) => !chiedeGuida(v.type) || typeof v.vehicleDrivable === "boolean")
  .refine((v) => !chiedeFeriti(v.type) || typeof v.injuries === "boolean");

export const areaMandaSegnalazione = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ chiave: z.string().regex(RE_CHIAVE_INVIO), dati: z.unknown() }).parse(input))
  .handler(async ({ data }): Promise<EsitoArea<Segnalazione>> => {
    const letta = schemaSegnalazione.safeParse(data.dati);
    if (!letta.success) return { ok: false, code: "invalid_data" };
    if (troppe("segnalazioni", 30)) return { ok: false, code: "too_many_requests" };
    return conSessione(async (token) => {
      const r = await werentApi<{ report?: Record<string, unknown> }>("POST", "/member/segnalazioni", letta.data, {
        "x-member-token": token,
        "idempotency-key": data.chiave,
      });
      const s = pulisci(r?.report ?? {});
      if (!RE_CODICE_SEGNALAZIONE.test(s.code)) throw new WerentApiError(503, "unreachable", "Risposta senza numero");
      return s;
    });
  });
