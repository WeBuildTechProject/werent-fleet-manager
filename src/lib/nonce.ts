/**
 * (audit del 15/12/2026) Nonce della CSP: un valore casuale per ogni pagina. src/server.ts lo mette nella CSP e nella
 * richiesta (questa intestazione interna), il router lo legge da qui e lo scrive sugli script della pagina
 * (`ssr.nonce` di TanStack). Uno script iniettato non ha il nonce e il browser non lo esegue.
 */
export const INTESTAZIONE_NONCE = "x-werent-nonce";

export function nuovoNonce(): string {
  const b = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...b));
}

/** Solo un nonce fatto da noi: 18 byte in base64 sono 24 caratteri, senza «=». */
export function nonceValido(v: string | null | undefined): string | undefined {
  return v && /^[A-Za-z0-9+/]{24}$/.test(v) ? v : undefined;
}
