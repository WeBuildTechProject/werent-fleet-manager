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
    /** Campi in più dell'errore, se il gestionale li manda (dalla 1.0.269: `reason` dell'annullo, `n` del conducente doppio). */
    readonly dettagli: Record<string, unknown> | null = null,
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

export type MetodoApi = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * (gestionale 1.0.259, API-SITO §3quinquies) Corpo binario: i file dell'area cliente e del check-in viaggiano come corpo
 * della richiesta (`Content-Type: image/jpeg`, `image/png` o `application/pdf`), non in JSON.
 */
export type CorpoFile = { bytes: ArrayBuffer | Uint8Array; tipo: string };

async function chiama(method: MetodoApi, path: string, body: unknown, headers: Record<string, string>, file?: CorpoFile, attesaMs?: number): Promise<Response> {
  const { url, key } = settings();
  // (1.0.257, API-SITO §3quater) Indirizzo del visitatore in ogni chiamata: il gestionale conta i limiti per visitatore
  // su questo (senza, conterebbe tutto il sito come un solo visitatore). Fuori da Cloudflare (sviluppo) non c'è.
  // (gestionale 1.0.258) Anche in `X-Werent-Visitor`, che passa intatta anche se il gestionale è dietro Cloudflare.
  const visitatore = intestazioniVisitatore(ipVisitatore());
  try {
    return await fetch(`${url}/api/public/v1${path}`, {
      method,
      headers: {
        authorization: `Bearer ${key}`,
        ...(file ? { "content-type": file.tipo } : body !== undefined ? { "content-type": "application/json" } : {}),
        ...visitatore,
        ...headers,
      },
      ...(file ? { body: file.bytes as BodyInit } : body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(attesaMs ?? (file ? 60_000 : 20_000)),
    });
  } catch {
    throw new WerentApiError(
      503,
      "unreachable",
      "Prenotazione online momentaneamente non disponibile: riprova tra poco o contattaci",
    );
  }
}

async function leggiJson(res: Response): Promise<Record<string, unknown> | null> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    // Risposta non JSON (pagina d'errore di un proxy): come un gestionale che non risponde.
    throw new WerentApiError(503, "unreachable", "Prenotazione online momentaneamente non disponibile: riprova tra poco o contattaci");
  }
}

function erroreDa(res: Response, data: Record<string, unknown> | null): WerentApiError {
  // Errori del gestionale: il messaggio è già scritto per il cliente. Chiave errata o errori interni: messaggio generico.
  const generic = res.status === 401 || res.status >= 500;
  return new WerentApiError(
    res.status,
    String(data?.["error"] ?? "error"),
    generic && res.status !== 503
      ? "Prenotazione online momentaneamente non disponibile: riprova tra poco o contattaci"
      : String(data?.["message"] ?? "Richiesta non riuscita"),
    data?.["details"] && typeof data["details"] === "object" ? (data["details"] as Record<string, unknown>) : null,
  );
}

export async function werentApi<T>(
  method: MetodoApi,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
  file?: CorpoFile,
  /** Tempo massimo più corto del solito: lo usano le pagine che non possono aspettare (prezzi.server.ts). */
  attesaMs?: number,
): Promise<T> {
  const res = await chiama(method, path, body, headers, file, attesaMs);
  const data = await leggiJson(res);
  if (!res.ok) throw erroreDa(res, data);
  return data as T;
}

/**
 * (gestionale 1.0.259) Risposta non JSON del gestionale (PDF della fattura): torna i byte e il tipo. Gli errori sono JSON
 * come sempre.
 */
export async function werentApiFile(path: string, headers: Record<string, string> = {}): Promise<{ bytes: ArrayBuffer; tipo: string; nome: string | null }> {
  const res = await chiama("GET", path, undefined, headers);
  if (!res.ok) throw erroreDa(res, await leggiJson(res).catch(() => null));
  const disp = res.headers.get("content-disposition") ?? "";
  const nome = /filename="([A-Za-z0-9_.-]{1,120})"/.exec(disp)?.[1] ?? null;
  return { bytes: await res.arrayBuffer(), tipo: res.headers.get("content-type") ?? "application/octet-stream", nome };
}

// (P5) La conversione dell'ora italiana serve anche nel browser (controlli della ricerca): sta in src/lib/sito/fuso.ts.
export { romeToIso } from "@/lib/sito/fuso";
