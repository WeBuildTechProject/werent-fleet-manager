/**
 * Variabili d'ambiente del sito che servono anche nella pagina (indirizzo del sito, anteprima sì/no).
 *
 * Nel server si leggono da `process.env` (nel Worker le mette Cloudflare: `vars` della configurazione). Nel browser
 * `process` non c'è: il server scrive gli stessi valori in `window.__WERENT__` dentro la pagina (vedi
 * `ScriptAmbiente` in `src/routes/__root.tsx`), così server e browser producono lo stesso HTML (niente differenze
 * all'idratazione) e canonical e hreflang puntano all'indirizzo giusto anche nell'anteprima.
 */

export const SITE_URL_PREDEFINITO = "https://www.werentsrl.com";
/** Indirizzo fisso dell'anteprima (`deploy/pubblica-anteprima-auto.ps1`): le stesse regole di sicurezza del sito vero. */
export const HOST_ANTEPRIMA = "anteprima.werentsrl.com";

export type AmbienteSito = {
  siteUrl: string;
  anteprima: boolean;
  /** Solo nell'anteprima: nome di chi è entrato con l'account del gestionale (lo aggiunge src/server.ts). */
  utente?: string;
};

declare global {
  interface Window {
    __WERENT__?: AmbienteSito;
  }
}

/** Legge una variabile del server senza rompersi nel browser (dove `process` non esiste). */
export function variabileServer(nome: string, env?: unknown): string | undefined {
  if (env && typeof env === "object" && nome in env) {
    const v = (env as Record<string, unknown>)[nome];
    if (typeof v === "string") return v;
  }
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env?.[nome];
}

/** Solo indirizzi https completi (o http per le prove in locale), senza barra finale; altrimenti il predefinito. */
export function normalizzaSiteUrl(valore: string | undefined): string {
  if (!valore) return SITE_URL_PREDEFINITO;
  try {
    const u = new URL(valore.trim());
    if (
      u.protocol !== "https:" &&
      !(u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))
    )
      return SITE_URL_PREDEFINITO;
    return `${u.protocol}//${u.host}`;
  } catch {
    return SITE_URL_PREDEFINITO;
  }
}

export function anteprimaAttiva(env?: unknown): boolean {
  return variabileServer("ANTEPRIMA", env) === "1";
}

/** Valori correnti: nel server dalle variabili, nel browser da quelli scritti dal server nella pagina. */
export function ambienteSito(env?: unknown): AmbienteSito {
  if (typeof window !== "undefined") {
    return window.__WERENT__ ?? { siteUrl: SITE_URL_PREDEFINITO, anteprima: false };
  }
  return {
    siteUrl: normalizzaSiteUrl(variabileServer("SITE_URL", env)),
    anteprima: anteprimaAttiva(env),
  };
}
