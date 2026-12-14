/**
 * Gettone dell'anteprima rilasciato dal gestionale (decisione del responsabile del 14/12/2026: l'anteprima si apre
 * solo a chi ha un account del gestionale, con login e 2FA del gestionale; niente Cloudflare Access).
 *
 * Contratto del gestionale (API-SITO §3ter, 1.0.256): JWT compatto firmato EdDSA (Ed25519), intestazione
 * `{"alg":"EdDSA","typ":"JWT","kid"}`, dati `{"iss":"https://gestionale.werentsrl.com","aud":"anteprima","sub","name",
 * "iat","exp","jti"}` (8 ore). Si controlla con WebCrypto contro la chiave pubblica del gestionale scelta per `kid`
 * nel JWK Set di `GET /api/public/v1/anteprima/chiave`.
 */

/** Differenza massima ammessa fra gli orologi del gestionale e di Cloudflare, per `iat` e `nbf`. */
export const TOLLERANZA_OROLOGIO_S = 60;

export type DatiGettone ={ sub: string; nome: string; exp: number };
export type EsitoGettone = ({ ok: true } & DatiGettone) | { ok: false; motivo: string };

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

export type ChiavePubblica = JsonWebKey & { kid?: string };

/** Chiavi Ed25519 del JWK Set del gestionale (`{"keys":[{kty,crv,x,kid,alg,use}]}`); le altre si scartano. */
export function estraiChiavi(dati: unknown): ChiavePubblica[] {
  if (!dati || typeof dati !== "object") return [];
  const o = dati as Record<string, unknown>;
  const candidati: unknown[] = Array.isArray(o["keys"]) ? (o["keys"] as unknown[]) : [];
  return candidati.filter((c): c is ChiavePubblica => {
    if (!c || typeof c !== "object") return false;
    const k = c as ChiavePubblica;
    return (
      k.kty === "OKP" &&
      k.crv === "Ed25519" &&
      typeof k.x === "string" &&
      (k.use === undefined || k.use === "sig") &&
      (k.alg === undefined || k.alg === "EdDSA")
    );
  });
}

/** La chiave con il `kid` dell'intestazione; senza `kid` nel gettone vale solo se il gestionale ne ha una sola. */
export function chiavePerKid(chiavi: ChiavePubblica[], kid: string | null): ChiavePubblica | null {
  if (kid) return chiavi.find((k) => k.kid === kid) ?? null;
  return chiavi.length === 1 ? chiavi[0]! : null;
}

/** `kid` dell'intestazione del gettone (prima della verifica: serve solo a scegliere la chiave). */
export function kidDelGettone(gettone: string | null | undefined): string | null {
  const h = gettone?.split(".")[0];
  if (!h || !/^[A-Za-z0-9_-]+$/.test(h)) return null;
  const kid = leggiJson(h)?.["kid"];
  return typeof kid === "string" && kid.length > 0 && kid.length <= 200 ? kid : null;
}

export async function verificaGettone(
  gettone: string | null | undefined,
  jwk: JsonWebKey,
  attesi: { iss: string; ora?: number },
): Promise<EsitoGettone> {
  if (!gettone) return { ok: false, motivo: "gettone mancante" };
  const parti = gettone.split(".");
  if (parti.length !== 3 || parti.some((p) => !/^[A-Za-z0-9_-]+$/.test(p)))
    return { ok: false, motivo: "gettone malformato" };
  const [h, p, s] = parti as [string, string, string];
  const testa = leggiJson(h);
  const corpo = leggiJson(p);
  if (!testa || !corpo) return { ok: false, motivo: "gettone malformato" };
  // Solo EdDSA: «none», RS256 o algoritmi simmetrici non si accettano mai.
  if (testa["alg"] !== "EdDSA") return { ok: false, motivo: "algoritmo non ammesso" };
  if (testa["typ"] !== undefined && testa["typ"] !== "JWT") return { ok: false, motivo: "tipo non ammesso" };

  if (typeof jwk.x !== "string") return { ok: false, motivo: "chiave pubblica non valida" };
  const materiale: JsonWebKey = { kty: "OKP", crv: "Ed25519", x: jwk.x, ext: true };
  let firmaOk = false;
  try {
    const chiave = await crypto.subtle.importKey("jwk", materiale, { name: "Ed25519" }, false, [
      "verify",
    ]);
    firmaOk = await crypto.subtle.verify(
      { name: "Ed25519" },
      chiave,
      base64UrlInByte(s),
      new TextEncoder().encode(`${h}.${p}`),
    );
  } catch {
    firmaOk = false;
  }
  if (!firmaOk) return { ok: false, motivo: "firma non valida" };

  const aud = corpo["aud"];
  const lista = Array.isArray(aud) ? aud : [aud];
  if (!lista.includes("anteprima")) return { ok: false, motivo: "aud non valido" };
  if (corpo["iss"] !== attesi.iss) return { ok: false, motivo: "emittente sbagliato" };
  const ora = attesi.ora ?? Math.floor(Date.now() / 1000);
  const exp = corpo["exp"];
  if (typeof exp !== "number" || exp <= ora) return { ok: false, motivo: "gettone scaduto" };
  // (revisione del 14/12/2026, punto basso) Un gettone «del futuro» non si accetta: `iat` c'è sempre (il gestionale lo
  // mette, API-SITO §3ter) e non può superare l'ora di adesso; `nbf` è facoltativo ma, se c'è, deve essere già valido.
  // 60 secondi di tolleranza per la differenza fra l'orologio del gestionale e quello di Cloudflare.
  const iat = corpo["iat"];
  if (typeof iat !== "number" || !Number.isFinite(iat) || iat > ora + TOLLERANZA_OROLOGIO_S)
    return { ok: false, motivo: "gettone emesso nel futuro" };
  const nbf = corpo["nbf"];
  if (nbf !== undefined && (typeof nbf !== "number" || !Number.isFinite(nbf) || nbf > ora + TOLLERANZA_OROLOGIO_S))
    return { ok: false, motivo: "gettone non ancora valido" };
  const sub = corpo["sub"];
  if (typeof sub !== "string" && typeof sub !== "number")
    return { ok: false, motivo: "utente mancante" };
  const nome = typeof corpo["name"] === "string" ? corpo["name"] : "";
  return { ok: true, sub: String(sub), nome, exp };
}
