/**
 * Gettone dell'anteprima rilasciato dal gestionale (decisione del responsabile del 14/12/2026: l'anteprima si apre
 * solo a chi ha un account del gestionale, con login e 2FA del gestionale; niente Cloudflare Access).
 *
 * Gettone compatto JWT firmato EdDSA (Ed25519): `aud` = "anteprima", `iss` = indirizzo del gestionale, `sub` (id
 * utente), `name`, `exp` (8 ore). Si controlla con WebCrypto contro la chiave pubblica JWK del gestionale.
 */

export type DatiGettone = { sub: string; nome: string; exp: number };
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

/** La chiave pubblica può arrivare come JWK, come `{ jwk }` o come `{ keys: [...] }`: si prende la prima Ed25519. */
export function estraiJwk(dati: unknown): JsonWebKey | null {
  if (!dati || typeof dati !== "object") return null;
  const o = dati as Record<string, unknown>;
  const candidati: unknown[] = Array.isArray(o["keys"])
    ? (o["keys"] as unknown[])
    : [o["jwk"] ?? o];
  for (const c of candidati) {
    if (c && typeof c === "object") {
      const k = c as JsonWebKey;
      if (k.kty === "OKP" && k.crv === "Ed25519" && typeof k.x === "string") return k;
    }
  }
  return null;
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
  const sub = corpo["sub"];
  if (typeof sub !== "string" && typeof sub !== "number")
    return { ok: false, motivo: "utente mancante" };
  const nome = typeof corpo["name"] === "string" ? corpo["name"] : "";
  return { ok: true, sub: String(sub), nome, exp };
}
