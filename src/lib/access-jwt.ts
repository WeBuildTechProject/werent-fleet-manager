/**
 * Controllo del gettone di Cloudflare Access (header `Cf-Access-Jwt-Assertion`) per l'anteprima del nuovo sito.
 *
 * Perché nel Worker e non solo su Cloudflare: la decisione del responsabile del 14/12/2026 vuole l'anteprima chiusa
 * anche se la regola di Access mancasse o fosse sbagliata (`deploy/pubblica-anteprima-auto.ps1`, righe 9-10). Il Worker
 * quindi rifiuta tutto ciò che non porta un gettone firmato dal team di Access.
 *
 * Solo WebCrypto (presente nei Worker e in Node): nessuna libreria in più. Firma RS256 controllata contro i certificati
 * pubblici del team (`https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`), tenuti in memoria per qualche minuto.
 */

export type ChiaviAccess = { keys: JsonWebKey[] };

export type OpzioniVerifica = {
  /** Nome del team di Zero Trust (la parte prima di `.cloudflareaccess.com`). */
  team: string;
  /** Valori «aud» ammessi (tag dell'applicazione di Access). Vuoto = non si controlla. */
  aud?: readonly string[];
  /** Ora in secondi (per le prove). */
  ora?: number;
  /** Lettura dei certificati (per le prove); di solito fetch verso l'indirizzo del team. */
  prendiChiavi?: (indirizzo: string) => Promise<ChiaviAccess>;
};

export type EsitoVerifica = { ok: true; email?: string } | { ok: false; motivo: string };

/** Il nome del team finisce in un indirizzo: si accettano solo lettere, cifre e trattini. */
export function teamValido(team: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(team);
}

export function emittenteAccess(team: string): string {
  return `https://${team}.cloudflareaccess.com`;
}

/** Elenco «aud» dalla variabile ACCESS_AUD: uno o più valori separati da virgola. */
export function elencoAud(valore: string | undefined): string[] {
  return (valore ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function base64UrlInByte(testo: string): Uint8Array<ArrayBuffer> {
  const b64 = testo.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function leggiJson(parte: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(base64UrlInByte(parte)));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------- certificati in memoria */

const DURATA_CACHE_MS = 5 * 60_000;
// Dopo una lettura forzata (chiave «kid» sconosciuta) si aspetta un po' prima di riprovare: un gettone inventato non
// deve far scaricare i certificati a ogni richiesta.
const PAUSA_RILETTURA_MS = 30_000;

type VoceCache = { chiavi: ChiaviAccess; letteAlle: number };
const cache = new Map<string, VoceCache>();

/** Solo per le prove: svuota i certificati tenuti in memoria. */
export function svuotaCacheAccess(): void {
  cache.clear();
}

async function prendiChiaviDaRete(indirizzo: string): Promise<ChiaviAccess> {
  const risposta = await fetch(indirizzo, { headers: { accept: "application/json" } });
  if (!risposta.ok) throw new Error(`certificati di Access non letti (${risposta.status})`);
  const dati = (await risposta.json()) as { keys?: unknown };
  return { keys: Array.isArray(dati.keys) ? (dati.keys as JsonWebKey[]) : [] };
}

async function chiavePerKid(
  team: string,
  kid: string,
  oraMs: number,
  prendi: (indirizzo: string) => Promise<ChiaviAccess>,
): Promise<JsonWebKey | undefined> {
  const indirizzo = `${emittenteAccess(team)}/cdn-cgi/access/certs`;
  const trova = (c: ChiaviAccess) => c.keys.find((k) => (k as { kid?: string }).kid === kid);
  let voce = cache.get(team);
  if (!voce || oraMs - voce.letteAlle > DURATA_CACHE_MS) {
    voce = { chiavi: await prendi(indirizzo), letteAlle: oraMs };
    cache.set(team, voce);
  }
  let chiave = trova(voce.chiavi);
  // Access cambia le chiavi ogni tanto: se il «kid» non c'è si rilegge una volta (non più di una ogni 30 secondi).
  if (!chiave && oraMs - voce.letteAlle > PAUSA_RILETTURA_MS) {
    voce = { chiavi: await prendi(indirizzo), letteAlle: oraMs };
    cache.set(team, voce);
    chiave = trova(voce.chiavi);
  }
  return chiave;
}

/* ---------------------------------------------------------------- verifica */

export async function verificaGettoneAccess(
  gettone: string | null | undefined,
  opzioni: OpzioniVerifica,
): Promise<EsitoVerifica> {
  if (!teamValido(opzioni.team))
    return { ok: false, motivo: "team di Access non impostato o non valido" };
  if (!gettone) return { ok: false, motivo: "gettone mancante" };
  const parti = gettone.split(".");
  if (parti.length !== 3 || parti.some((p) => !/^[A-Za-z0-9_-]+$/.test(p)))
    return { ok: false, motivo: "gettone malformato" };
  const [h, p, s] = parti as [string, string, string];
  const testa = leggiJson(h);
  const corpo = leggiJson(p);
  if (!testa || !corpo) return { ok: false, motivo: "gettone malformato" };
  // Solo RS256: «none» o algoritmi simmetrici non si accettano mai.
  if (testa["alg"] !== "RS256") return { ok: false, motivo: "algoritmo non ammesso" };
  const kid = testa["kid"];
  if (typeof kid !== "string" || !kid) return { ok: false, motivo: "kid mancante" };

  const oraS = opzioni.ora ?? Math.floor(Date.now() / 1000);
  let jwk: JsonWebKey | undefined;
  try {
    jwk = await chiavePerKid(
      opzioni.team,
      kid,
      oraS * 1000,
      opzioni.prendiChiavi ?? prendiChiaviDaRete,
    );
  } catch {
    return { ok: false, motivo: "certificati di Access non raggiungibili" };
  }
  if (!jwk) return { ok: false, motivo: "chiave sconosciuta" };

  let firmaOk = false;
  try {
    const {
      kid: _k,
      alg: _a,
      use: _u,
      ...materiale
    } = jwk as JsonWebKey & { kid?: string; use?: string };
    const chiave = await crypto.subtle.importKey(
      "jwk",
      { ...materiale, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    firmaOk = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      chiave,
      base64UrlInByte(s),
      new TextEncoder().encode(`${h}.${p}`),
    );
  } catch {
    firmaOk = false;
  }
  if (!firmaOk) return { ok: false, motivo: "firma non valida" };

  if (corpo["iss"] !== emittenteAccess(opzioni.team))
    return { ok: false, motivo: "emittente sbagliato" };
  const exp = corpo["exp"];
  if (typeof exp !== "number" || exp <= oraS) return { ok: false, motivo: "gettone scaduto" };
  const nbf = corpo["nbf"];
  // Un minuto di tolleranza sugli orologi solo per «non prima di».
  if (typeof nbf === "number" && nbf > oraS + 60)
    return { ok: false, motivo: "gettone non ancora valido" };

  const ammessi = opzioni.aud ?? [];
  if (ammessi.length) {
    const aud = corpo["aud"];
    const lista = Array.isArray(aud) ? aud : [aud];
    if (!lista.some((a) => typeof a === "string" && ammessi.includes(a)))
      return { ok: false, motivo: "aud non ammesso" };
  }
  const email = corpo["email"];
  return typeof email === "string" ? { ok: true, email } : { ok: true };
}
