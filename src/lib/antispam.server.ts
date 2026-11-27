import { getRequest } from "@tanstack/react-start/server";

/**
 * Antispam della prenotazione nativa (solo lato server).
 *
 *  - IP reale del visitatore: dietro Cloudflare sta in `CF-Connecting-IP`. `X-Forwarded-For` lo può scrivere chiunque,
 *    quindi si usa solo in sviluppo, quando Cloudflare non c'è.
 *  - Limite di richieste per indirizzo, tenuto nella memoria dell'istanza: su Cloudflare le istanze sono tante e durano
 *    poco, quindi è un freno ai casi semplici (un programma che martella da un indirizzo), non una garanzia. Il limite
 *    vero resta nel gestionale (blocchi in corso per cliente e per categoria).
 *  - Turnstile (verifica «non sono un robot» di Cloudflare): predisposto e SPENTO finché non ci sono le chiavi
 *    `TURNSTILE_SECRET_KEY` (server) e `VITE_TURNSTILE_SITE_KEY` (pagina). Accenderlo è una decisione del responsabile.
 */

export function clientIp(): string | null {
  let headers: Headers | null = null;
  try {
    headers = getRequest()?.headers ?? null;
  } catch {
    headers = null;
  }
  if (!headers) return null;
  const cf = headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf.slice(0, 64);
  // Fuori da Cloudflare (sviluppo sul computer): il primo indirizzo di X-Forwarded-For, se c'è.
  if (import.meta.env.DEV) return headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) || "locale";
  return null;
}

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5000;

/** true se la richiesta può passare; false se l'indirizzo ha superato `max` richieste nella finestra. */
export function allow(scope: string, ip: string | null, max: number, windowMs: number, now = Date.now()): boolean {
  // Senza indirizzo (non dovrebbe succedere dietro Cloudflare) tutti condividono un solo contatore, più largo.
  const key = `${scope}:${ip ?? "senza-indirizzo"}`;
  const limit = ip ? max : max * 10;
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    if (buckets.size >= MAX_BUCKETS) buckets.clear();
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  b.count += 1;
  return b.count <= limit;
}

/** Solo per le prove. */
export function resetAntispam() {
  buckets.clear();
}

export function turnstileEnabled(): boolean {
  return Boolean(process.env["TURNSTILE_SECRET_KEY"]);
}

/**
 * Verifica del gettone Turnstile. Spento (senza chiave segreta) risponde sempre true.
 * Acceso: senza gettone, con gettone rifiutato o se Cloudflare non risponde → false (si chiede di riprovare).
 */
export async function verifyTurnstile(token: string | null | undefined, ip: string | null, fetcher: typeof fetch = fetch): Promise<boolean> {
  const secret = process.env["TURNSTILE_SECRET_KEY"];
  if (!secret) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip && ip !== "locale") body.set("remoteip", ip);
    const res = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
