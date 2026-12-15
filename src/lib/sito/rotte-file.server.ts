/**
 * (P8, P11 — gestionale 1.0.259) Pezzi comuni delle rotte del server che passano file al gestionale (caricamento di
 * patente e documento, PDF delle fatture). Le funzioni del server di TanStack hanno già il controllo dell'origine
 * (src/start.ts); queste rotte no, quindi lo fanno qui: solo richieste dalle pagine del sito stesso.
 */
import { allow, clientIp } from "@/lib/antispam.server";
import { WerentApiError } from "@/lib/werent-api.server";

import { codiceErroreCaricamento, type CodiceErrore } from "./area";
import { MAX_FILE, problemaFile, tipoDaContenuto, type TipoFile } from "./file";

export function risposta(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store" },
  });
}
export const errore = (status: number, code: CodiceErrore) => risposta(status, { ok: false, code });

/** Solo dalle pagine del sito: intestazione Origin uguale all'indirizzo della richiesta (o Sec-Fetch-Site same-origin). */
export function stessaOrigine(request: Request): boolean {
  const origine = request.headers.get("origin");
  if (origine) return origine === new URL(request.url).origin;
  return request.headers.get("sec-fetch-site") === "same-origin";
}

export function troppiCaricamenti(): boolean {
  return !allow("area-file", clientIp(), 30, 15 * 60_000);
}

/** Corpo della richiesta = il file. Controlla dimensione e tipo dal contenuto prima di passarlo al gestionale. */
export async function leggiFile(request: Request): Promise<{ ok: true; bytes: Uint8Array; tipo: TipoFile } | { ok: false; status: number; code: CodiceErrore }> {
  const dichiarata = Number(request.headers.get("content-length") ?? "0");
  if (dichiarata > MAX_FILE) return { ok: false, status: 413, code: "file_too_large" };
  const bytes = new Uint8Array(await request.arrayBuffer());
  const p = problemaFile(bytes);
  if (p) return { ok: false, status: p === "file_too_large" ? 413 : 415, code: p };
  return { ok: true, bytes, tipo: tipoDaContenuto(bytes)! };
}

export function rispostaErrore(e: unknown): Response {
  if (e instanceof WerentApiError) {
    const code = codiceErroreCaricamento(e.code, e.status, e.message);
    return errore(e.status >= 400 && e.status < 600 ? e.status : 502, code);
  }
  console.error("file", e);
  return errore(503, "unreachable");
}
