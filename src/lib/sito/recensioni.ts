/**
 * Recensioni del sito (pacchetto P13): solo quelle che lo staff ha pubblicato nel gestionale, pagina «Recensioni del
 * sito» (`GET /api/public/v1/recensioni`, API-SITO §3quater, 1.0.257, decisione 11 del 14/12/2026). Nessun voto o testo
 * scritto nel sito: se il gestionale non risponde o le liste sono vuote, la sezione non si vede.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { werentApi } from "@/lib/werent-api.server";

export type WRiepilogoRecensioni = {
  branchId: string;
  branchCode: string;
  branchName: string;
  rating: number;
  reviewCount: number;
  source: string;
  /** Giorno in cui lo staff ha letto voto e numero (AAAA-MM-GG). */
  readOn: string;
};
export type WRecensione = {
  id: string;
  branchId: string | null;
  authorName: string;
  stars: number;
  date: string;
  lang: string | null;
  text: string;
  source: string;
};
export type WRecensioni = { summaries: WRiepilogoRecensioni[]; reviews: WRecensione[] };

/** Tiene solo i dati ben formati: un voto fuori scala o un numero mancante non arriva mai alla pagina. */
export function pulisciRecensioni(r: unknown): WRecensioni {
  const o = (r ?? {}) as { summaries?: unknown; reviews?: unknown };
  const summaries = (Array.isArray(o.summaries) ? o.summaries : []).filter(
    (s): s is WRiepilogoRecensioni =>
      !!s &&
      typeof s === "object" &&
      typeof (s as WRiepilogoRecensioni).rating === "number" &&
      (s as WRiepilogoRecensioni).rating >= 1 &&
      (s as WRiepilogoRecensioni).rating <= 5 &&
      Number.isInteger((s as WRiepilogoRecensioni).reviewCount) &&
      (s as WRiepilogoRecensioni).reviewCount > 0 &&
      typeof (s as WRiepilogoRecensioni).branchName === "string",
  );
  const reviews = (Array.isArray(o.reviews) ? o.reviews : []).filter(
    (x): x is WRecensione =>
      !!x &&
      typeof x === "object" &&
      typeof (x as WRecensione).text === "string" &&
      (x as WRecensione).text.trim().length > 0 &&
      typeof (x as WRecensione).authorName === "string" &&
      Number.isInteger((x as WRecensione).stars) &&
      (x as WRecensione).stars >= 1 &&
      (x as WRecensione).stars <= 5,
  );
  return { summaries, reviews };
}

export function vuote(r: WRecensioni | null): boolean {
  return !r || (r.summaries.length === 0 && r.reviews.length === 0);
}

/** In memoria 5 minuti per sede (il gestionale manda Cache-Control di 5 minuti); gli errori non si tengono. */
const inMemoria = new Map<string, { scade: number; dati: Promise<WRecensioni> }>();
const DURATA = import.meta.env.DEV ? 1_000 : 5 * 60_000;

export const werentRecensioni = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ branchId: z.string().uuid().nullish() }).parse(input ?? {}))
  .handler(async ({ data }): Promise<WRecensioni | null> => {
    const chiave = data.branchId ?? "tutte";
    const v = inMemoria.get(chiave);
    let dati = v && v.scade > Date.now() ? v.dati : null;
    if (!dati) {
      const q = data.branchId ? `?branchId=${encodeURIComponent(data.branchId)}` : "";
      dati = werentApi<unknown>("GET", `/recensioni${q}`).then(pulisciRecensioni);
      inMemoria.set(chiave, { scade: Date.now() + DURATA, dati });
      dati.catch(() => inMemoria.delete(chiave));
    }
    try {
      return await dati;
    } catch {
      return null;
    }
  });

/** Per i loader: mai un errore, al massimo nessuna recensione. */
export function caricaRecensioni(branchId?: string | null): Promise<WRecensioni | null> {
  return werentRecensioni({ data: { branchId: branchId ?? null } }).catch(() => null);
}

/**
 * Dati strutturati schema.org solo con dati veri del gestionale: AggregateRating della sede (voto e numero letti dallo
 * staff). Senza riepilogo della sede, niente.
 */
export function aggregateRating(r: WRecensioni | null, branchId: string): Record<string, unknown> | null {
  const s = r?.summaries.find((x) => x.branchId === branchId);
  if (!s) return null;
  return {
    "@type": "AggregateRating",
    ratingValue: Math.round(s.rating * 10) / 10,
    reviewCount: s.reviewCount,
    bestRating: 5,
    worstRating: 1,
  };
}
