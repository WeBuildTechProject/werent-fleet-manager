/**
 * Prezzi della prima schermata della prenotazione già nella pagina (15/12/2026). Chi apre `/prenota/…` da zero aspettava
 * il codice e poi i prezzi: su un telefono lento 4–5 secondi. Ora li chiede il server mentre prepara la pagina
 * (`prezzi.server.ts`) e il browser parte da quelli, senza rifare la stessa richiesta.
 *
 * Mai prezzi vecchi: valgono solo per la ricerca con cui sono stati chiesti (stessa chiave) e la loro età si conta da
 * quando il browser ha aperto la pagina, con il suo orologio: quello del server può essere diverso.
 */
import { hashKey } from "@tanstack/react-query";

import type { Lingua } from "@/i18n/lingue";
import type { WConfig, WFullQuote, WProtection, WSearchRow } from "@/lib/werent-booking.functions";

import type { Ricerca, viaggioDa } from "./prenotazione";

type Trip = NonNullable<ReturnType<typeof viaggioDa>>["trip"];

/** Cosa manda il server con la pagina: le auto (primo passo) o il preventivo (passi dopo). Nessun dato della persona. */
export type PrezziPagina = { chiave: string; auto?: WSearchRow[]; preventivo?: WFullQuote };

export const chiaveRicerca = (trip: Trip, lingua: Lingua) => ["sito-search", trip, lingua] as const;

export const chiavePreventivo = (x: {
  trip: Trip;
  categoria: string | undefined;
  protezione: string | undefined;
  extra: { extraId: string; quantity: number }[];
  nascita: string | null;
  codice: string | undefined;
  lingua: Lingua;
}) => ["sito-quote", x.trip, x.categoria, x.protezione, x.extra, x.nascita, x.codice, x.lingua] as const;

/** Protezione: quella scelta, altrimenti la consigliata, altrimenti la prima che dà il gestionale. */
export function protezioneScelta(config: WConfig, r: Ricerca): WProtection | null {
  const p = config.protections;
  return p.find((x) => x.id === r.prot) ?? p.find((x) => x.recommended) ?? p[0] ?? null;
}

/** Punto di partenza per react-query, solo se i prezzi della pagina sono proprio di questa richiesta. */
export function partenza<T>(
  prezzi: PrezziPagina | null | undefined,
  chiave: readonly unknown[],
  dati: T | undefined,
): { initialData: T; initialDataUpdatedAt: number } | Record<string, never> {
  if (!prezzi || dati === undefined || prezzi.chiave !== hashKey(chiave)) return {};
  return {
    initialData: dati,
    initialDataUpdatedAt: typeof window === "undefined" ? Date.now() : performance.timeOrigin,
  };
}
