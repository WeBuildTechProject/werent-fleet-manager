/**
 * Cancello dell'anteprima del nuovo sito (pacchetto P0, ANALISI-SITO §5.1 punto 1 e §5.5).
 *
 * Decisione del responsabile del 14/12/2026: niente Cloudflare Access; l'anteprima si apre solo a chi ha un account
 * del gestionale (login e 2FA del gestionale). Con la variabile `ANTEPRIMA` = "1" (la mette solo
 * `deploy/pubblica-anteprima-auto.ps1`):
 * - senza il cookie `__Host-anteprima` valido: nessun contenuto, 302 verso
 *   `<gestionale>/anteprima-accesso?ritorno=<percorso>`; eccezioni `/robots.txt` (Disallow: /) e `/__accesso`;
 * - `/__accesso?codice=…&ritorno=…`: il Worker scambia il codice con il gettone (`POST /api/public/anteprima/scambio`
 *   con la chiave API del sito), mette il cookie (8 ore) e torna al percorso;
 * - a ogni richiesta: firma, aud, iss ed exp del gettone con la chiave pubblica del gestionale (in memoria 10 minuti);
 *   ogni 15 minuti per sessione `GET /api/public/anteprima/verifica` (utente ancora attivo?); se no, via il cookie e
 *   di nuovo all'accesso;
 * - se manca qualcosa (chiave API, gestionale non raggiungibile, chiave pubblica non leggibile): 403 con il segno
 *   `anteprima-riservata` (lo cerca lo script di pubblicazione), mai contenuti;
 * - `/__esci`: toglie il cookie;
 * - su tutte le risposte `X-Robots-Tag: noindex, nofollow`.
 * Senza `ANTEPRIMA` niente cambia rispetto a prima (stesso robots.txt del sito vero).
 */
import { estraiJwk, verificaGettone } from "./anteprima-gettone";
import { anteprimaAttiva, normalizzaSiteUrl, variabileServer } from "./ambiente";

export const SEGNO_ANTEPRIMA = "anteprima-riservata";
export const ROBOTS_NOINDEX = "noindex, nofollow";
export const COOKIE_ANTEPRIMA = "__Host-anteprima";
export const DURATA_SESSIONE_S = 8 * 3600;
const CACHE_CHIAVE_MS = 10 * 60_000;
const INTERVALLO_VERIFICA_MS = 15 * 60_000;

/** robots.txt del sito vero: lo stesso testo che prima stava in public/robots.txt (indirizzo del sito dall'ambiente). */
export function robotsSitoVero(siteUrl: string): string {
  return `User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: Twitterbot
Allow: /

User-agent: facebookexternalhit
Allow: /

User-agent: *
Allow: /
Disallow: /gestionale
Disallow: /auth
Disallow: /area-clienti

Sitemap: ${siteUrl}/sitemap.xml
`;
}

export const ROBOTS_ANTEPRIMA = "User-agent: *\nDisallow: /\n";

export function rispostaRobots(env?: unknown): Response {
  const anteprima = anteprimaAttiva(env);
  const testo = anteprima
    ? ROBOTS_ANTEPRIMA
    : robotsSitoVero(normalizzaSiteUrl(variabileServer("SITE_URL", env)));
  const headers = new Headers({
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "public, max-age=3600",
  });
  if (anteprima) headers.set("x-robots-tag", ROBOTS_NOINDEX);
  return new Response(testo, { status: 200, headers });
}

function paginaSemplice(
  status: number,
  titolo: string,
  corpo: string,
  extra?: HeadersInit,
): Response {
  const html = `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>${titolo} · WeRent</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #0f1412; color: #c5ccc8; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
      main { max-width: 30rem; text-align: center; }
      h1 { color: #fff; font-size: 1.4rem; margin: 0 0 .5rem; }
      p { margin: 0 0 .5rem; }
      a { color: #8cc4a0; }
    </style>
  </head>
  <body>
    ${corpo}
  </body>
</html>`;
  const headers = new Headers(extra);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store");
  headers.set("x-robots-tag", ROBOTS_NOINDEX);
  return new Response(html, { status, headers });
}

export function paginaAnteprimaRiservata(extra?: HeadersInit): Response {
  return paginaSemplice(
    403,
    "Anteprima riservata",
    `<main id="${SEGNO_ANTEPRIMA}" data-segno="${SEGNO_ANTEPRIMA}">
      <h1>Anteprima riservata allo staff WeRent</h1>
      <p>Per entrare serve l'accesso con l'account del gestionale WeRent.</p>
      <p lang="en">Staff-only preview of the new WeRent website.</p>
    </main>`,
    extra,
  );
}

/* ---------------------------------------------------------------- configurazione e aiuti */

export type ConfigAnteprima = {
  /** Indirizzo del gestionale (WERENT_API_URL), senza barra finale. */
  api: string;
  chiaveApi: string;
  /** Origine del gestionale: emittente atteso del gettone e indirizzo della pagina d'accesso. */
  gestionale: string;
};

export function configurazioneAnteprima(env?: unknown): ConfigAnteprima | null {
  const api = (variabileServer("WERENT_API_URL", env) ?? "").trim().replace(/\/+$/, "");
  const chiaveApi = (variabileServer("WERENT_API_KEY", env) ?? "").trim();
  if (!api || !chiaveApi) return null;
  try {
    const u = new URL(api);
    if (u.protocol !== "https:" && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) return null;
    return { api, chiaveApi, gestionale: u.origin };
  } catch {
    return null;
  }
}

/** Percorso di ritorno: solo un percorso del sito (inizia con «/», non con «//» né «/\»), altrimenti la home. */
export function percorsoRitorno(valore: string | null | undefined): string {
  if (!valore || valore.length > 2000) return "/";
  if (!valore.startsWith("/") || valore.startsWith("//") || valore.startsWith("/\\")) return "/";
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(valore)) return "/";
  return valore;
}

export function indirizzoAccesso(cfg: ConfigAnteprima, ritorno: string): string {
  return `${cfg.gestionale}/anteprima-accesso?ritorno=${encodeURIComponent(percorsoRitorno(ritorno))}`;
}

function leggiCookie(request: Request, nome: string): string | null {
  const intestazione = request.headers.get("cookie") ?? "";
  for (const parte of intestazione.split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nome) return v.join("=") || null;
  }
  return null;
}

const COOKIE_VIA = `${COOKIE_ANTEPRIMA}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

function rimanda(location: string, cookie?: string): Response {
  const headers = new Headers({
    location,
    "cache-control": "no-store",
    "x-robots-tag": ROBOTS_NOINDEX,
  });
  if (cookie) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}

/* ---------------------------------------------------------------- chiamate al gestionale */

export type Prove = { fetch?: typeof fetch; ora?: number };

const chiaviInMemoria = new Map<string, { jwk: JsonWebKey; letta: number }>();
const ultimeVerifiche = new Map<string, number>();

/** Solo per le prove. */
export function svuotaMemoriaAnteprima(): void {
  chiaviInMemoria.clear();
  ultimeVerifiche.clear();
}

function intestazioni(cfg: ConfigAnteprima, altre?: Record<string, string>): Headers {
  return new Headers({
    authorization: `Bearer ${cfg.chiaveApi}`,
    accept: "application/json",
    ...altre,
  });
}

async function chiavePubblica(cfg: ConfigAnteprima, prove: Prove): Promise<JsonWebKey | null> {
  const oraMs = (prove.ora ?? Date.now() / 1000) * 1000;
  const voce = chiaviInMemoria.get(cfg.api);
  if (voce && oraMs - voce.letta < CACHE_CHIAVE_MS) return voce.jwk;
  try {
    const r = await (prove.fetch ?? fetch)(`${cfg.api}/api/public/anteprima/chiave`, {
      headers: intestazioni(cfg),
    });
    if (!r.ok) return null;
    const jwk = estraiJwk(await r.json());
    if (!jwk) return null;
    chiaviInMemoria.set(cfg.api, { jwk, letta: oraMs });
    return jwk;
  } catch {
    return null;
  }
}

/** L'utente è ancora attivo nel gestionale? «errore» = gestionale non raggiungibile o risposta inattesa. */
async function utenteAttivo(
  cfg: ConfigAnteprima,
  gettone: string,
  prove: Prove,
): Promise<"si" | "no" | "errore"> {
  try {
    const r = await (prove.fetch ?? fetch)(`${cfg.api}/api/public/anteprima/verifica`, {
      headers: intestazioni(cfg, { "x-anteprima-token": gettone }),
    });
    if ([401, 403, 404, 410].includes(r.status)) return "no";
    if (!r.ok) return "errore";
    const dati = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    const valore = dati["attivo"] ?? dati["active"] ?? dati["ok"];
    return valore === false ? "no" : "si";
  } catch {
    return "errore";
  }
}

/* ---------------------------------------------------------------- cancello */

export type EsitoCancello =
  /** Senza ANTEPRIMA: il sito risponde come sempre. */
  | { tipo: "libero" }
  /** Anteprima, accesso valido: si prosegue; il nome va nel nastro. */
  | { tipo: "entra"; nome: string }
  | { tipo: "risposta"; risposta: Response };

export async function cancelloAnteprima(
  request: Request,
  env?: unknown,
  prove: Prove = {},
): Promise<EsitoCancello> {
  if (!anteprimaAttiva(env)) return { tipo: "libero" };
  const url = new URL(request.url);
  const cfg = configurazioneAnteprima(env);
  const risposta = (r: Response): EsitoCancello => ({ tipo: "risposta", risposta: r });
  if (!cfg) {
    console.warn("anteprima: WERENT_API_URL o WERENT_API_KEY mancanti, anteprima chiusa");
    return risposta(paginaAnteprimaRiservata());
  }
  const ora = prove.ora ?? Math.floor(Date.now() / 1000);

  if (url.pathname === "/__esci") {
    const corpo = `<main><h1>Sei uscito dall'anteprima</h1>
      <p><a href="${indirizzoAccesso(cfg, "/")}">Entra di nuovo</a></p></main>`;
    return risposta(paginaSemplice(200, "Uscita", corpo, { "set-cookie": COOKIE_VIA }));
  }

  if (url.pathname === "/__accesso") {
    const ritorno = percorsoRitorno(url.searchParams.get("ritorno"));
    const codice = url.searchParams.get("codice") ?? "";
    if (!codice || codice.length > 500) return risposta(rimanda(indirizzoAccesso(cfg, ritorno)));
    let gettone = "";
    try {
      const r = await (prove.fetch ?? fetch)(`${cfg.api}/api/public/anteprima/scambio`, {
        method: "POST",
        headers: intestazioni(cfg, { "content-type": "application/json" }),
        body: JSON.stringify({ codice }),
      });
      if (r.ok) {
        const dati = (await r.json()) as { token?: unknown };
        if (typeof dati.token === "string") gettone = dati.token;
      }
    } catch {
      gettone = "";
    }
    if (!gettone) {
      console.warn("anteprima: scambio del codice non riuscito");
      return risposta(paginaAnteprimaRiservata());
    }
    const jwk = await chiavePubblica(cfg, prove);
    if (!jwk) return risposta(paginaAnteprimaRiservata());
    const esito = await verificaGettone(gettone, jwk, { iss: cfg.gestionale, ora });
    if (!esito.ok) {
      console.warn(`anteprima: gettone ricevuto non valido (${esito.motivo})`);
      return risposta(paginaAnteprimaRiservata());
    }
    ultimeVerifiche.set(gettone, ora * 1000);
    const durata = Math.max(0, Math.min(DURATA_SESSIONE_S, esito.exp - ora));
    const cookie = `${COOKIE_ANTEPRIMA}=${gettone}; Path=/; Max-Age=${durata}; HttpOnly; Secure; SameSite=Lax`;
    return risposta(rimanda(ritorno, cookie));
  }

  const richiesto = percorsoRitorno(url.pathname + url.search);
  const gettone = leggiCookie(request, COOKIE_ANTEPRIMA);
  if (!gettone) return risposta(rimanda(indirizzoAccesso(cfg, richiesto)));

  const jwk = await chiavePubblica(cfg, prove);
  if (!jwk) {
    console.warn("anteprima: chiave pubblica del gestionale non leggibile, anteprima chiusa");
    return risposta(paginaAnteprimaRiservata());
  }
  const esito = await verificaGettone(gettone, jwk, { iss: cfg.gestionale, ora });
  if (!esito.ok) return risposta(rimanda(indirizzoAccesso(cfg, richiesto), COOKIE_VIA));

  const ultima = ultimeVerifiche.get(gettone);
  if (ultima === undefined || ora * 1000 - ultima >= INTERVALLO_VERIFICA_MS) {
    const attivo = await utenteAttivo(cfg, gettone, prove);
    if (attivo === "errore") return risposta(paginaAnteprimaRiservata());
    if (attivo === "no") {
      ultimeVerifiche.delete(gettone);
      return risposta(rimanda(indirizzoAccesso(cfg, richiesto), COOKIE_VIA));
    }
    // Tetto alla memoria: i gettoni durano 8 ore, le sessioni dello staff sono poche.
    if (ultimeVerifiche.size > 1000) ultimeVerifiche.clear();
    ultimeVerifiche.set(gettone, ora * 1000);
  }
  return { tipo: "entra", nome: esito.nome };
}

/** Nell'HTML delle pagine dell'anteprima: il nome di chi è entrato, per il nastro (vedi src/lib/ambiente.ts). */
export function conUtenteNellaPagina(html: string, nome: string): string {
  const valore = JSON.stringify(nome).replace(/</g, "\\u003c");
  return html.replace("window.__WERENT__={", `window.__WERENT__={"utente":${valore},`);
}
