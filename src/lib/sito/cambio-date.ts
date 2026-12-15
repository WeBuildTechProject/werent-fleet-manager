/**
 * Cambio date dalla pagina della prenotazione (gestionale 1.0.264, API-SITO §3sexies punto 2). È solo una richiesta: la
 * prenotazione non cambia finché la sede non la applica, e il prezzo si chiama sempre «indicativo». La pagina lo mostra
 * solo se `GET /bookings/:code` ha il campo `change`: un gestionale più vecchio non lo manda.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { CODICI_LINGUA } from "@/i18n/lingue";
import { guard, wrap, type WQuote } from "@/lib/werent-booking.functions";
import { romeToIso, werentApi } from "@/lib/werent-api.server";

import { RE_CHIAVE_INVIO } from "./chiave-invio";

export type WCambioPreventivo = {
  available: boolean;
  currentTotalCents: number;
  quote: WQuote | null;
  differenceCents: number | null;
  problem: { code: string; message: string } | null;
};

const giorno = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ora = z.string().regex(/^\d{2}:\d{2}$/);
const base = z.object({
  code: z.string().trim().min(4).max(40),
  t: z.string().trim().min(10).max(64),
  dal: giorno,
  oraDal: ora,
  al: giorno,
  oraAl: ora,
  lang: z.enum(CODICI_LINGUA).default("it"),
});
const corpo = (d: z.infer<typeof base>) => ({ t: d.t, pickupAt: romeToIso(d.dal, d.oraDal), returnAt: romeToIso(d.al, d.oraAl), lang: d.lang });
const indirizzo = (code: string) => `/bookings/${encodeURIComponent(code)}/modifica`;

export const cambioPreventivo = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => base.parse(input))
  .handler(async ({ data }) =>
    wrap(() => {
      guard("cambio-preventivo", 20, 60_000);
      return werentApi<WCambioPreventivo>("POST", `${indirizzo(data.code)}/preventivo`, corpo(data));
    }),
  );

export const cambioRichiedi = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    base.extend({ message: z.string().trim().max(1000).nullish(), chiave: z.string().regex(RE_CHIAVE_INVIO) }).parse(input),
  )
  .handler(async ({ data }) =>
    wrap(async () => {
      guard("cambio", 10, 15 * 60_000);
      const r = await werentApi<{ code: string }>(
        "POST",
        indirizzo(data.code),
        { ...corpo(data), ...(data.message ? { message: data.message } : {}) },
        { "idempotency-key": data.chiave },
      );
      return { code: r.code };
    }),
  );

/** «2027-03-01T09:00:00.000Z» → giorno e ora di Roma, per i campi del modulo. */
export function giornoEOra(iso: string): { giorno: string; ora: string } {
  const v = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return { giorno: v.slice(0, 10), ora: v.slice(11, 16) };
}
