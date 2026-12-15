/**
 * (P8, gestionale 1.0.259 §3quinquies punto 3) Passkey con il WebAuthn del browser, senza librerie: il gestionale dà le
 * opzioni nella forma JSON di SimpleWebAuthn (binari in base64url) e vuole la risposta nella stessa forma. Qui solo le
 * conversioni; le chiamate passano dalle funzioni del server (src/lib/sito/area.ts). Finché il gestionale non le accende
 * le chiamate rispondono 503 `passkeys_unavailable` e le pagine mostrano «presto disponibili».
 */

export function base64urlInBuffer(v: string): ArrayBuffer {
  const b64 = v.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(v.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export function bufferInBase64url(b: ArrayBuffer | ArrayBufferView): string {
  const u = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  let bin = "";
  for (const x of u) bin += String.fromCharCode(x);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

type Json = Record<string, unknown>;
const conId = (c: unknown) => {
  const x = c as Json;
  return { ...x, id: base64urlInBuffer(String(x["id"])) };
};

/** Opzioni di registrazione (JSON) → opzioni per `navigator.credentials.create`. */
export function opzioniCreazione(o: Json): PublicKeyCredentialCreationOptions {
  const user = (o["user"] ?? {}) as Json;
  return {
    ...(o as object),
    challenge: base64urlInBuffer(String(o["challenge"])),
    user: { ...(user as object), id: base64urlInBuffer(String(user["id"])) },
    excludeCredentials: Array.isArray(o["excludeCredentials"]) ? o["excludeCredentials"].map(conId) : [],
  } as unknown as PublicKeyCredentialCreationOptions;
}

/** Opzioni di accesso (JSON) → opzioni per `navigator.credentials.get`. */
export function opzioniAccesso(o: Json): PublicKeyCredentialRequestOptions {
  return {
    ...(o as object),
    challenge: base64urlInBuffer(String(o["challenge"])),
    allowCredentials: Array.isArray(o["allowCredentials"]) ? o["allowCredentials"].map(conId) : [],
  } as unknown as PublicKeyCredentialRequestOptions;
}

/** Credenziale del browser → JSON per il gestionale (RegistrationResponseJSON o AuthenticationResponseJSON). */
export function credenzialeInJson(c: PublicKeyCredential): Json {
  const r = c.response as AuthenticatorAttestationResponse & AuthenticatorAssertionResponse;
  const response: Json = { clientDataJSON: bufferInBase64url(r.clientDataJSON) };
  if ("attestationObject" in r && r.attestationObject) {
    response["attestationObject"] = bufferInBase64url(r.attestationObject);
    if (typeof r.getTransports === "function") response["transports"] = r.getTransports();
  }
  if ("authenticatorData" in r && r.authenticatorData) {
    response["authenticatorData"] = bufferInBase64url(r.authenticatorData);
    response["signature"] = bufferInBase64url(r.signature);
    if (r.userHandle) response["userHandle"] = bufferInBase64url(r.userHandle);
  }
  return {
    id: c.id,
    rawId: bufferInBase64url(c.rawId),
    type: c.type,
    response,
    clientExtensionResults: c.getClientExtensionResults?.() ?? {},
    ...(c.authenticatorAttachment ? { authenticatorAttachment: c.authenticatorAttachment } : {}),
  };
}

/** Il browser sa usare le passkey? (WebAuthn presente e pagina sicura.) */
export function passkeySupportate(): boolean {
  return typeof window !== "undefined" && window.isSecureContext && typeof window.PublicKeyCredential === "function" && !!navigator.credentials;
}

/** Errori del browser → codici dell'area: annullata dalla persona, già registrata, altro. */
export function erroreBrowser(e: unknown): "passkey_cancelled" | "passkey_exists" | "invalid_passkey" {
  const nome = e && typeof e === "object" && "name" in e ? String((e as { name: unknown }).name) : "";
  if (nome === "NotAllowedError" || nome === "AbortError") return "passkey_cancelled";
  if (nome === "InvalidStateError") return "passkey_exists";
  return "invalid_passkey";
}
