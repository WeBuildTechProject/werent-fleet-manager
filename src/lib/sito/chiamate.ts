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
 * (controllo di qualità del 16/12/2026, n. 6) Errore di una chiamata da mostrare al cliente: la risposta del gestionale
 * (`{ code, message }`, scritta per il cliente) com'è; un'eccezione del browser (rete caduta: «Failed to fetch», «Load
 * failed»…) diventa solo un codice, senza il messaggio tecnico, che in italiano finiva a schermo così com'era.
 */
export function erroreChiamata(e: unknown): { code: string; message?: string } {
  if (e && typeof e === "object" && !(e instanceof Error)) {
    const x = e as { code?: unknown; message?: unknown };
    if (typeof x.code === "string" && x.code)
      return typeof x.message === "string" ? { code: x.code, message: x.message } : { code: x.code };
  }
  return { code: codiceEccezione(e) };
}

/** Risposte che non cambiano riprovando: link sbagliato o scaduto, dati della richiesta non validi, anteprima scaduta. */
const RISPOSTE_DEFINITIVE: ReadonlySet<string> = new Set(["not_found", "link_expired", "invalid", ANTEPRIMA_SCADUTA]);

/**
 * (prova da cliente del 17/12/2026) Nuovi tentativi di una lettura con un link (`retry` di react-query): con una risposta
 * definitiva nessuno. Prima un link sbagliato lasciava la pagina grigia per 7 secondi, il tempo dei tre tentativi. Rete
 * caduta, gestionale che non risponde e codici non previsti si riprovano come prima, al massimo `max` volte.
 */
export function riprovaLettura(max: number): (giaFatti: number, e: unknown) => boolean {
  return (giaFatti, e) => giaFatti < max && !RISPOSTE_DEFINITIVE.has(erroreChiamata(e).code);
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
