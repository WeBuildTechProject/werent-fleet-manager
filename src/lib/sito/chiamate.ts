/**
 * Chiamate del browser alle funzioni e alle rotte del sito (revisione del 15/12/2026, punti M4 e B6): un `fetch` che
 * riconosce l'accesso all'anteprima scaduto e lo stato da mostrare dopo una lettura.
 *
 * Nell'anteprima, con il cookie scaduto, il cancello (src/lib/anteprima.ts) risponde 302 verso il gestionale anche alle
 * chiamate della pagina. Seguendolo il browser si ferma per l'origine diversa e resta solo un errore di rete uguale a
 * «gestionale non raggiungibile». Qui il rimando non si segue: se c'è, l'accesso è scaduto e la pagina lo dice. Il
 * cancello non cambia (lo script di pubblicazione controlla proprio quel 302). Sul sito vero è il `fetch` di sempre.
 */
import { ambienteSito } from "@/lib/ambiente";

export const ANTEPRIMA_SCADUTA = "anteprima_scaduta";

export async function fetchSito(url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof window === "undefined" || !ambienteSito().anteprima) return fetch(url, init);
  const r = await fetch(url, { ...init, redirect: "manual" });
  if (r.type === "opaqueredirect") throw new Error(ANTEPRIMA_SCADUTA);
  return r;
}

/** Codice da mostrare per una chiamata che non ha avuto risposta. */
export function codiceEccezione(e: unknown): typeof ANTEPRIMA_SCADUTA | "unreachable" {
  return e instanceof Error && e.message === ANTEPRIMA_SCADUTA ? ANTEPRIMA_SCADUTA : "unreachable";
}

/**
 * Cosa mostrare dopo una lettura: i dati appena letti o, se è andata male, gli ultimi validi; l'errore sempre a parte.
 * `error` è una chiamata senza risposta (react-query tiene comunque i dati di prima).
 */
export function statoLettura<T>(
  q: { data: { ok: true; data: T } | { ok: false; code: string } | undefined; error: unknown },
  ultimo: T | null,
): { dati: T | null; errore: string | null } {
  return {
    dati: q.data?.ok ? q.data.data : ultimo,
    errore: q.error ? codiceEccezione(q.error) : q.data && !q.data.ok ? q.data.code : null,
  };
}
