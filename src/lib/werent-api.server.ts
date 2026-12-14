/**
 * Collegamento al gestionale We Rent (WE RENT MANAGEMENT SYSTEM, API /api/public/v1).
 * Solo lato server: la chiave non arriva mai al browser.
 *
 * Variabili (in sviluppo nel file .env, in produzione come segreto Cloudflare):
 *   WERENT_API_URL  es. http://localhost:8080 sul Mac, https://gestionale.werentsrl.com in produzione
 *   WERENT_API_KEY  chiave creata nel gestionale (Impostazioni → Collegamento con il sito)
 */

import { createServerOnlyFn } from "@tanstack/react-start";

import { clientIp } from "@/lib/antispam.server";
import { intestazioniVisitatore } from "@/lib/sito/visitatore";

/** Indirizzo del visitatore: solo nel server (nel pacchetto del browser questa parte non c'è). */
const ipVisitatore = createServerOnlyFn(() => clientIp());

export class WerentApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function settings() {
  const url = (process.env["WERENT_API_URL"] ?? "").replace(/\/$/, "");
  const key = process.env["WERENT_API_KEY"] ?? "";
  if (!url || !key)
    throw new WerentApiError(
      503,
      "not_configured",
      "Prenotazione online momentaneamente non disponibile",
    );
  return { url, key };
}

export async function werentApi<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  const { url, key } = settings();
  // (1.0.257, API-SITO §3quater) Indirizzo del visitatore in ogni chiamata: il gestionale conta i limiti per visitatore
  // su questo (senza, conterebbe tutto il sito come un solo visitatore). Fuori da Cloudflare (sviluppo) non c'è.
  // (gestionale 1.0.258) Anche in `X-Werent-Visitor`, che passa intatta anche se il gestionale è dietro Cloudflare.
  const visitatore = intestazioniVisitatore(ipVisitatore());
  let res: Response;
  try {
    res = await fetch(`${url}/api/public/v1${path}`, {
      method,
      headers: {
        authorization: `Bearer ${key}`,
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...visitatore,
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new WerentApiError(
      503,
      "unreachable",
      "Prenotazione online momentaneamente non disponibile: riprova tra poco o contattaci",
    );
  }
  const text = await res.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  if (!res.ok) {
    // Errori del gestionale: il messaggio è già scritto per il cliente. Chiave errata o errori interni: messaggio generico.
    const generic = res.status === 401 || res.status >= 500;
    throw new WerentApiError(
      res.status,
      String(data?.["error"] ?? "error"),
      generic && res.status !== 503
        ? "Prenotazione online momentaneamente non disponibile: riprova tra poco o contattaci"
        : String(data?.["message"] ?? "Richiesta non riuscita"),
    );
  }
  return data as T;
}

// (P5) La conversione dell'ora italiana serve anche nel browser (controlli della ricerca): sta in src/lib/sito/fuso.ts.
export { romeToIso } from "@/lib/sito/fuso";
