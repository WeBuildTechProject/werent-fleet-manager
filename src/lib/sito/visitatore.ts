/**
 * Indirizzo del visitatore nelle chiamate al gestionale (API-SITO §3quater, gestionale 1.0.258).
 *
 * Il gestionale sta anche lui dietro Cloudflare: la `CF-Connecting-IP` mandata dal Worker viene sostituita con
 * l'indirizzo del Worker, e tutti i visitatori finirebbero in un solo contatore. Per questo si manda anche
 * `X-Werent-Visitor`, che il gestionale legge solo con una chiave API valida e con la precedenza su `CF-Connecting-IP`.
 * `CF-Connecting-IP` si tiene comunque (vale se il gestionale non è dietro Cloudflare).
 *
 * L'indirizzo arriva solo da `CF-Connecting-IP` della richiesta del browser (lo scrive Cloudflare); `X-Forwarded-For`
 * lo può scrivere chiunque e vale solo in sviluppo (vedi `clientIp` in `antispam.server.ts`).
 */

/** Solo cifre, lettere esadecimali, «.» e «:» (IPv4 o IPv6), un indirizzo solo: il resto non si manda. */
const FORMA_INDIRIZZO = /^[0-9a-fA-F.:]{2,45}$/;

export function intestazioniVisitatore(ip: string | null | undefined): Record<string, string> {
  const v = ip?.trim();
  if (!v || !FORMA_INDIRIZZO.test(v)) return {};
  return { "cf-connecting-ip": v, "x-werent-visitor": v };
}
