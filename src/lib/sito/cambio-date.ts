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

export type WRichiestaCambio = { code: string; status: string; pickupAt: string; returnAt: string };

/** Richiesta da mostrare: quella appena mandata finché la prenotazione riletta non porta la stessa. */
export function richiestaDaMostrare(dellaPrenotazione: WRichiestaCambio | null | undefined, inviata: WRichiestaCambio | null): WRichiestaCambio | null {
  return inviata && dellaPrenotazione?.code !== inviata.code ? inviata : (dellaPrenotazione ?? null);
}

/** Testo del perché non si può (`change.reason`), e se dire di chiamare la sede. */
export function percheNo(motivo: string | null): { chiave: string; telefono: boolean } | null {
  if (motivo === "richiesta_aperta" || motivo === "stato") return null; // lo dicono già la richiesta o la prenotazione
  // Le date di una prenotazione fatta altrove le cambia solo chi l'ha venduta: la sede non può, inutile farla chiamare.
  if (motivo === "broker") return { chiave: "sito.cambio.broker", telefono: false };
  if (motivo === "site_test") return { chiave: "sito.errori.site_test_change", telefono: false };
  if (motivo === "iniziata" || motivo === "consegnata") return { chiave: "sito.cambio.iniziato", telefono: true };
  return { chiave: "sito.errori.change_not_possible", telefono: true };
}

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
      const c = corpo(data);
      const r = await werentApi<{ code: string; request?: Partial<WRichiestaCambio> | null }>(
        "POST",
        indirizzo(data.code),
        { ...c, ...(data.message ? { message: data.message } : {}) },
        { "idempotency-key": data.chiave },
      );
      // Numero e date bastano per dire «ricevuta» subito, anche se poi la prenotazione non si rilegge.
      return { code: r.code, status: r.request?.status ?? "ricevuta", pickupAt: r.request?.pickupAt ?? c.pickupAt, returnAt: r.request?.returnAt ?? c.returnAt };
    }),
  );

/** «2027-03-01T09:00:00.000Z» → giorno e ora di Roma, per i campi del modulo. */
export function giornoEOra(iso: string): { giorno: string; ora: string } {
  const v = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return { giorno: v.slice(0, 10), ora: v.slice(11, 16) };
}
