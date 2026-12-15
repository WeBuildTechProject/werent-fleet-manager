/**
 * Cancello dell'anteprima del nuovo sito (pacchetto P0, ANALISI-SITO §5.1 punto 1 e §5.5).
 *
 * Decisione del responsabile del 14/12/2026: niente Cloudflare Access; l'anteprima si apre solo a chi ha un account
 * del gestionale (login e 2FA del gestionale). Con la variabile `ANTEPRIMA` = "1" (la mette solo
 * `deploy/pubblica-anteprima-auto.ps1`):
 * - senza il cookie `__Host-anteprima` valido: nessun contenuto, 302 verso
 *   `<gestionale>/anteprima-accesso?ritorno=<percorso>`; eccezioni `/robots.txt` (Disallow: /) e `/__accesso`;
 * Contratti del gestionale in werent-management-system/docs/werent/API-SITO.md §3ter (1.0.256):
 * - `/__accesso?codice=…&ritorno=…`: il Worker scambia il codice con il gettone
 *   (`POST /api/public/v1/anteprima/scambio` `{codice}` con la chiave API di prova → `{gettone, scadenza, ritorno,
 *   utente}`), mette il cookie (8 ore) e torna al `ritorno` della RISPOSTA (ricontrollato come percorso); se lo scambio
 *   non riesce (`400 codice_non_valido`) pagina «Accesso non riuscito» con il collegamento per riprovare. Risposta
 *   sempre `no-store` e `Referrer-Policy: no-referrer`; il codice non va mai nei log;
 * - a ogni richiesta: firma, typ, aud, iss ed exp del gettone con la chiave pubblica del gestionale scelta per `kid`
 *   (`GET /api/public/v1/anteprima/chiave`, JWK Set in memoria 10 minuti, riletto subito se arriva un `kid` nuovo);
 *   ogni 15 minuti per utente `GET /api/public/v1/anteprima/verifica?utente=<sub>` → `{attivo}`; con `false` via il
 *   cookie e di nuovo all'accesso; se il gestionale non risponde si chiude (di nuovo all'accesso, mai contenuti);
 * - se manca la configurazione (chiave API, indirizzo) o la chiave pubblica non è leggibile: 403 con il segno
 *   `anteprima-riservata` (lo cerca lo script di pubblicazione), mai contenuti;
 * - `/__esci`: toglie il cookie;
 * - su tutte le risposte `X-Robots-Tag: noindex, nofollow`.
 * Senza `ANTEPRIMA` niente cambia rispetto a prima (stesso robots.txt del sito vero).
 */
import { chiavePerKid, estraiChiavi, kidDelGettone, verificaGettone, type ChiavePubblica } from "./anteprima-gettone";
import { HOST_ANTEPRIMA, anteprimaAttiva, normalizzaSiteUrl, variabileServer } from "./ambiente";
import { intestazioniVisitatore } from "./sito/visitatore";

export const SEGNO_ANTEPRIMA = "anteprima-riservata";
export const ROBOTS_NOINDEX = "noindex, nofollow";
export const COOKIE_ANTEPRIMA = "__Host-anteprima";
export const DURATA_SESSIONE_S = 8 * 3600;
const CACHE_CHIAVE_MS = 10 * 60_000;
/** Un `kid` sconosciuto fa rileggere le chiavi, ma non più di una volta al minuto (gettoni falsi a raffica). */
const RILETTURA_KID_MS = 60_000;
const BASE = "/api/public/v1/anteprima";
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

/**
 * (revisione del 14/12/2026, punto basso) Anteprima accesa per questa richiesta: con `ANTEPRIMA=1` oppure quando arriva
 * sull'indirizzo dell'anteprima, anche se la variabile mancasse (configurazione sbagliata = chiuso, mai aperto).
 */
export function anteprimaPerRichiesta(request: Request | null | undefined, env?: unknown): boolean {
  if (anteprimaAttiva(env)) return true;
  if (!request) return false;
  try {
    return new URL(request.url).hostname === HOST_ANTEPRIMA;
  } catch {
    return false;
  }
}

export function rispostaRobots(env?: unknown, request?: Request): Response {
  const anteprima = anteprimaPerRichiesta(request, env);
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
  /** Indirizzo del visitatore (`CF-Connecting-IP` della richiesta), per le chiamate al gestionale. */
  visitatore?: string | null;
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

/**
 * Percorso di ritorno: solo un percorso del sito (inizia con «/», non con «//» né «/\», niente spazi, barre rovesciate
 * o caratteri di controllo, al massimo 1000 caratteri come accetta il gestionale), altrimenti la home.
 */
export function percorsoRitorno(valore: string | null | undefined): string {
  if (!valore || valore.length > 1000) return "/";
  if (!valore.startsWith("/") || valore.startsWith("//") || valore.startsWith("/\\")) return "/";
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0020\u007f\\]/.test(valore)) return "/";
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

const chiaviInMemoria = new Map<string, { chiavi: ChiavePubblica[]; letta: number }>();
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
    // (gestionale 1.0.258, API-SITO §3quater) Indirizzo del visitatore in ogni chiamata, anche in `X-Werent-Visitor`:
    // per il Registro accessi e i limiti del gestionale conta il visitatore, non il Worker.
    ...intestazioniVisitatore(cfg.visitatore),
    ...altre,
  });
}

async function leggiChiavi(cfg: ConfigAnteprima, prove: Prove, oraMs: number): Promise<ChiavePubblica[] | null> {
  try {
    const r = await (prove.fetch ?? fetch)(`${cfg.api}${BASE}/chiave`, { headers: intestazioni(cfg) });
    if (!r.ok) return null;
    const chiavi = estraiChiavi(await r.json());
    if (chiavi.length === 0) return null;
    chiaviInMemoria.set(cfg.api, { chiavi, letta: oraMs });
    return chiavi;
  } catch {
    return null;
  }
}

/** Chiave pubblica per il `kid` del gettone: dalla memoria, oppure riletta (scaduta la memoria o `kid` nuovo). */
async function chiavePubblica(
  cfg: ConfigAnteprima,
  kid: string | null,
  prove: Prove,
): Promise<{ chiave: ChiavePubblica | null; leggibile: boolean }> {
  const oraMs = (prove.ora ?? Date.now() / 1000) * 1000;
  const voce = chiaviInMemoria.get(cfg.api);
  if (voce && oraMs - voce.letta < CACHE_CHIAVE_MS) {
    const k = chiavePerKid(voce.chiavi, kid);
    if (k || oraMs - voce.letta < RILETTURA_KID_MS) return { chiave: k, leggibile: true };
  }
  const chiavi = await leggiChiavi(cfg, prove, oraMs);
  if (!chiavi) return { chiave: null, leggibile: false };
  return { chiave: chiavePerKid(chiavi, kid), leggibile: true };
}

/** L'utente è ancora attivo nel gestionale? «errore» = gestionale non raggiungibile o risposta inattesa. */
async function utenteAttivo(
  cfg: ConfigAnteprima,
  sub: string,
  prove: Prove,
): Promise<"si" | "no" | "errore"> {
  try {
    const r = await (prove.fetch ?? fetch)(`${cfg.api}${BASE}/verifica?utente=${encodeURIComponent(sub)}`, {
      headers: intestazioni(cfg),
    });
    if (!r.ok) return "errore";
    const dati = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (dati["attivo"] === true) return "si";
    if (dati["attivo"] === false) return "no";
    return "errore";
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
  if (!anteprimaPerRichiesta(request, env)) return { tipo: "libero" };
  const url = new URL(request.url);
  const base = configurazioneAnteprima(env);
  const cfg = base && { ...base, visitatore: request.headers.get("cf-connecting-ip") };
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
    // Il codice monouso non deve finire nei log né nel Referer della pagina dopo.
    const riservata = { "referrer-policy": "no-referrer", "cache-control": "no-store" };
    const ritornoChiesto = percorsoRitorno(url.searchParams.get("ritorno"));
    const codice = url.searchParams.get("codice") ?? "";
    if (!codice || codice.length > 500) return risposta(rimanda(indirizzoAccesso(cfg, ritornoChiesto)));
    let dati: { gettone?: unknown; ritorno?: unknown } = {};
    try {
      // L'indirizzo del visitatore (per il Registro accessi del gestionale) lo aggiunge `intestazioni`.
      const r = await (prove.fetch ?? fetch)(`${cfg.api}${BASE}/scambio`, {
        method: "POST",
        headers: intestazioni(cfg, { "content-type": "application/json" }),
        body: JSON.stringify({ codice }),
      });
      if (r.ok) dati = (await r.json()) as typeof dati;
    } catch {
      dati = {};
    }
    const gettone = typeof dati.gettone === "string" ? dati.gettone : "";
    const nonRiuscito = () =>
      risposta(
        paginaSemplice(
          400,
          "Accesso non riuscito",
          `<main><h1>Accesso non riuscito</h1>
      <p>Il codice di accesso non è valido o è scaduto (vale un minuto e una volta sola).</p>
      <p><a href="${indirizzoAccesso(cfg, ritornoChiesto)}">Riprova</a></p></main>`,
          riservata,
        ),
      );
    if (!gettone) {
      console.warn("anteprima: scambio del codice non riuscito");
      return nonRiuscito();
    }
    const { chiave } = await chiavePubblica(cfg, kidDelGettone(gettone), prove);
    if (!chiave) return risposta(paginaAnteprimaRiservata(riservata));
    const esito = await verificaGettone(gettone, chiave, { iss: cfg.gestionale, ora });
    if (!esito.ok) {
      console.warn(`anteprima: gettone ricevuto non valido (${esito.motivo})`);
      return nonRiuscito();
    }
    ultimeVerifiche.set(esito.sub, ora * 1000);
    const durata = Math.max(0, Math.min(DURATA_SESSIONE_S, esito.exp - ora));
    const cookie = `${COOKIE_ANTEPRIMA}=${gettone}; Path=/; Max-Age=${durata}; HttpOnly; Secure; SameSite=Lax`;
    // Si torna al percorso che dice il gestionale (è quello legato al codice), ricontrollato.
    const ritorno = percorsoRitorno(typeof dati.ritorno === "string" ? dati.ritorno : ritornoChiesto);
    const r = rimanda(ritorno, cookie);
    r.headers.set("referrer-policy", "no-referrer");
    return risposta(r);
  }

  const richiesto = percorsoRitorno(url.pathname + url.search);
  const gettone = leggiCookie(request, COOKIE_ANTEPRIMA);
  if (!gettone) return risposta(rimanda(indirizzoAccesso(cfg, richiesto)));

  const { chiave, leggibile } = await chiavePubblica(cfg, kidDelGettone(gettone), prove);
  if (!leggibile) {
    console.warn("anteprima: chiave pubblica del gestionale non leggibile, anteprima chiusa");
    return risposta(paginaAnteprimaRiservata());
  }
  const esito = chiave
    ? await verificaGettone(gettone, chiave, { iss: cfg.gestionale, ora })
    : ({ ok: false, motivo: "kid sconosciuto" } as const);
  if (!esito.ok) return risposta(rimanda(indirizzoAccesso(cfg, richiesto), COOKIE_VIA));

  const ultima = ultimeVerifiche.get(esito.sub);
  if (ultima === undefined || ora * 1000 - ultima >= INTERVALLO_VERIFICA_MS) {
    const attivo = await utenteAttivo(cfg, esito.sub, prove);
    // Gestionale che non risponde: meglio chiudere (di nuovo all'accesso, cookie tenuto) che lasciare aperto.
    if (attivo === "errore") return risposta(rimanda(indirizzoAccesso(cfg, richiesto)));
    if (attivo === "no") {
      ultimeVerifiche.delete(esito.sub);
      return risposta(rimanda(indirizzoAccesso(cfg, richiesto), COOKIE_VIA));
    }
    // Tetto alla memoria: le persone dello staff sono poche.
    if (ultimeVerifiche.size > 1000) ultimeVerifiche.clear();
    ultimeVerifiche.set(esito.sub, ora * 1000);
  }
  return { tipo: "entra", nome: esito.nome };
}

/* ---------------------------------------------------------------- file statici dell'anteprima */

/**
 * (revisione del 14/12/2026, punto ALTO) Nell'anteprima i file di `public/` (llms.txt, img, font, assets, icone) devono
 * passare dal cancello. Con il collegamento predefinito `ASSETS` li servirebbe Cloudflare senza chiamare il Worker e,
 * anche chiamando il Worker, li servirebbe nitro (`env.ASSETS` in `.output/server/index.mjs`) prima di
 * `src/server.ts`. Per questo `deploy/pubblica-anteprima-auto.ps1` dà al collegamento questo nome, con
 * `run_worker_first`: nitro non lo vede, tutto arriva a `src/server.ts`, che serve il file solo dopo il cancello.
 * Sul sito vero il collegamento resta `ASSETS` e i file li serve Cloudflare come prima.
 */
export const COLLEGAMENTO_FILE_ANTEPRIMA = "ASSETS_ANTEPRIMA";

type ServizioFile = { fetch: (request: Request) => Promise<Response> };

function eServizioFile(v: unknown): v is ServizioFile {
  return !!v && typeof v === "object" && typeof (v as { fetch?: unknown }).fetch === "function";
}

/**
 * Il collegamento ai file dell'anteprima, se c'è. A `src/server.ts` nitro non passa `env`: lo si legge dalla richiesta
 * (`request.runtime.cloudflare.env`, messo da nitro) o da `globalThis.__env__`.
 */
export function fileStaticiAnteprima(request: Request, env?: unknown): ServizioFile | null {
  const candidati: unknown[] = [
    env,
    (request as unknown as { runtime?: { cloudflare?: { env?: unknown } } }).runtime?.cloudflare?.env,
    (globalThis as { __env__?: unknown }).__env__,
  ];
  for (const c of candidati) {
    if (c && typeof c === "object") {
      const s = (c as Record<string, unknown>)[COLLEGAMENTO_FILE_ANTEPRIMA];
      if (eServizioFile(s)) return s;
    }
  }
  return null;
}

/** Percorso che può essere un file di `public/` (ultimo pezzo con un'estensione): le pagine non si cercano tra i file. */
export function percorsoDiFile(pathname: string): boolean {
  const ultimo = pathname.split("/").pop() ?? "";
  return /\.[A-Za-z0-9]{1,8}$/.test(ultimo);
}

/** Nell'HTML delle pagine dell'anteprima: il nome di chi è entrato, per il nastro (vedi src/lib/ambiente.ts). */
export function conUtenteNellaPagina(html: string, nome: string): string {
  const valore = JSON.stringify(nome).replace(/</g, "\\u003c");
  // Con una funzione: in un testo di sostituzione i segni «$» del nome avrebbero un significato.
  return html.replace("window.__WERENT__={", () => `window.__WERENT__={"utente":${valore},`);
}
