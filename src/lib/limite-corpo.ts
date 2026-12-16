/**
 * Limite al corpo delle richieste, controllato all'ingresso del sito (src/server.ts) PRIMA che qualcuno lo legga o lo
 * validi (16/12/2026). Zod 3 ha un avviso alto: con elenchi enormi consuma memoria anche se c'è un massimo. Finché non si
 * passa a zod 4, qui i corpi enormi non arrivano alla validazione.
 *
 * `content-length` non basta: chi manda il corpo a pezzi non lo dichiara. In quel caso si contano i byte letti.
 */
import { MAX_FILE } from "./sito/file";

const KB = 1024;
/** Moduli, prenotazione, check-in (dati e accettazione): testi brevi e il gettone di Turnstile, pochi KB in tutto. */
export const LIMITE_MODULI = 64 * KB;
/** Pagine con la sessione di prima (gestionale interno: firme fino a 500.000 caratteri) e notifiche di Stripe e posta. */
export const LIMITE_INTERNO = 1024 * KB;

/** Rotte il cui corpo è un file: foto di patente e documento, foto delle segnalazioni. */
const CON_FILE = /^\/api\/sito\/(area\/(documenti|segnalazioni)|checkin\/[^/]+\/documenti)\/?$/;
const NOTIFICHE = /^\/(api\/public|lovable)\//;

export function limiteCorpo(request: Request): number {
  const { pathname } = new URL(request.url);
  if (CON_FILE.test(pathname)) return MAX_FILE;
  if (NOTIFICHE.test(pathname)) return LIMITE_INTERNO;
  // L'intestazione non prova chi è: alza solo il limite a 1 MB, il permesso lo controlla poi la funzione.
  if (pathname.startsWith("/_serverFn/") && /^Bearer ./.test(request.headers.get("authorization") ?? "")) return LIMITE_INTERNO;
  return LIMITE_MODULI;
}

function troppoGrande(): Response {
  return new Response(JSON.stringify({ ok: false, code: "file_too_large" }), {
    status: 413,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** La richiesta da passare avanti, oppure la risposta 413. Con la dimensione dichiarata il corpo non si tocca. */
export async function conLimite(request: Request): Promise<{ ok: true; request: Request } | { ok: false; risposta: Response }> {
  if (request.method === "GET" || request.method === "HEAD" || !request.body) return { ok: true, request };
  const limite = limiteCorpo(request);
  const dichiarata = request.headers.get("content-length");
  if (dichiarata !== null && /^\d+$/.test(dichiarata)) {
    // Più byte di quelli dichiarati non arrivano: li taglia HTTP.
    return Number(dichiarata) > limite ? { ok: false, risposta: troppoGrande() } : { ok: true, request };
  }
  const lettore = request.body.getReader();
  const pezzi: Uint8Array[] = [];
  let letti = 0;
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    letti += value.byteLength;
    if (letti > limite) {
      void lettore.cancel().catch(() => undefined);
      return { ok: false, risposta: troppoGrande() };
    }
    pezzi.push(value);
  }
  const corpo = new Uint8Array(letti);
  let da = 0;
  for (const p of pezzi) {
    corpo.set(p, da);
    da += p.byteLength;
  }
  return {
    ok: true,
    request: new Request(request.url, { method: request.method, headers: request.headers, body: corpo, signal: request.signal, redirect: "manual" }),
  };
}
