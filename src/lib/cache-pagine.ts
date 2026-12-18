/**
 * (18/12/2026, richiesta di Alessio Biddiri A1: errori 503 «error code: 1102») Le pagine pubbliche tenute nella memoria di
 * Cloudflare (Cache API). Prima ogni richiesta rifaceva tutta la pagina sul server: 160 KB di HTML, 7–15 ms di calcolo già
 * su un PC veloce, cioè al limite che Cloudflare concede a una richiesta; circa una su quattro finiva in 503.
 * Adesso la pagina si costruisce una volta e si riusa:
 *   - fino a 5 minuti è «fresca» e si serve così com'è;
 *   - dopo, fino a 24 ore, si serve ancora quella in memoria (il visitatore non aspetta e non rischia l'errore) e intanto
 *     se ne prepara una nuova in sottofondo: la visita seguente trova quella nuova. Su una pagina poco visitata il primo
 *     visitatore del mattino può quindi vedere i prezzi «da» e le date proposte calcolati il giorno prima (la ricerca
 *     propone il ritiro tra due giorni: resta una data futura). I prezzi veri sono quelli del percorso di prenotazione,
 *     che non passa mai da qui.
 * La chiave non comprende i parametri degli annunci (gclid, utm_…): la pagina è la stessa per tutti, e quei parametri li
 * legge il browser dall'indirizzo. Il nonce della CSP resta uno per risposta: in memoria c'è un segnaposto.
 * Mai in memoria: pagine private, anteprima, risposte con cookie, errori, rimandi.
 */

/** Valido per `nonceValido` (24 caratteri base64): il router lo scrive sugli script, qui si sostituisce a ogni risposta. */
export const NONCE_SEGNAPOSTO = "WeRentNonceSegnaposto000";
export const FRESCA_MS = 5 * 60_000;
/** Quanto la tiene Cloudflare al massimo (poi la butta da sé). */
export const TIENI_S = 24 * 3600;

const TRACCIAMENTO = /^(gclid|gbraid|wbraid|gclsrc|dclid|gad_source|gad_campaignid|fbclid|msclkid|ttclid|srsltid|_gl|utm_[a-z0-9_]+)$/i;
const INTESTAZIONE_CREATA = "x-werent-creata";
const INTESTAZIONE_CC = "x-werent-cc";

export type MemoriaPagine = { match(chiave: string): Promise<Response | undefined>; put(chiave: string, risposta: Response): Promise<void> };
export type Contesto = { waitUntil?: (p: Promise<unknown>) => void } | null | undefined;

/** Indirizzo senza i parametri degli annunci, con gli altri in ordine: è quello che si dà al rendering e la base della chiave. */
export function senzaTracciamento(url: URL): URL {
  const pulito = new URL(url.toString());
  const tenuti = [...pulito.searchParams.entries()].filter(([k]) => !TRACCIAMENTO.test(k)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  pulito.search = "";
  for (const [k, v] of tenuti) pulito.searchParams.append(k, v);
  pulito.hash = "";
  return pulito;
}

/** `null` = questa richiesta non passa dalla memoria (troppi parametri: sarebbe un modo per riempirla). */
export function chiavePagina(url: URL, build: string): string | null {
  const pulito = senzaTracciamento(url);
  if (pulito.search.length > 200 || [...pulito.searchParams.keys()].length > 6) return null;
  return `https://www.werentsrl.com/__pagine/${encodeURIComponent(build)}${pulito.pathname}${pulito.search}`;
}

/** Si può tenere solo una pagina riuscita, HTML, senza cookie e che il sito non ha dichiarato privata. */
export function daTenere(risposta: Response): boolean {
  if (risposta.status !== 200) return false;
  if (!(risposta.headers.get("content-type") ?? "").includes("text/html")) return false;
  if (risposta.headers.has("set-cookie")) return false;
  return !/private|no-store/i.test(risposta.headers.get("cache-control") ?? "");
}

function perIlVisitatore(html: string, intestazioni: Headers, nonce: string, stato: "nuova" | "memoria" | "memoria-vecchia"): Response {
  const headers = new Headers(intestazioni);
  const cc = headers.get(INTESTAZIONE_CC);
  headers.delete(INTESTAZIONE_CC);
  headers.delete(INTESTAZIONE_CREATA);
  headers.delete("content-length");
  headers.delete("age");
  if (cc !== null) {
    if (cc) headers.set("cache-control", cc);
    else headers.delete("cache-control");
  }
  headers.set("x-werent-pagina", stato);
  return new Response(html.replaceAll(NONCE_SEGNAPOSTO, nonce), { status: 200, headers });
}

/**
 * `rendi(indirizzo)` costruisce la pagina con il nonce segnaposto. Restituisce la risposta per il visitatore, con il suo
 * nonce. Se la memoria non risponde (errore di Cloudflare) si va avanti come prima, senza memoria.
 */
export async function conMemoriaPagine(opzioni: {
  url: URL;
  build: string;
  nonce: string;
  memoria: MemoriaPagine;
  ctx: Contesto;
  rendi: (indirizzo: URL) => Promise<Response>;
  ora?: number;
}): Promise<Response> {
  const { url, build, nonce, memoria, ctx, rendi } = opzioni;
  const ora = opzioni.ora ?? Date.now();
  const chiave = chiavePagina(url, build);
  const pulito = senzaTracciamento(url);

  const costruisci = async (): Promise<{ risposta: Response; html: string | null }> => {
    const risposta = await rendi(pulito);
    if (!chiave || !daTenere(risposta)) return { risposta, html: null };
    const html = await risposta.text();
    const headers = new Headers(risposta.headers);
    headers.delete("content-length");
    headers.set(INTESTAZIONE_CC, headers.get("cache-control") ?? "");
    headers.set(INTESTAZIONE_CREATA, String(opzioni.ora ?? Date.now()));
    headers.set("cache-control", `public, max-age=${TIENI_S}`);
    const salva = memoria.put(chiave, new Response(html, { status: 200, headers })).catch(() => undefined);
    if (ctx?.waitUntil) ctx.waitUntil(salva);
    else await salva;
    return { risposta, html };
  };

  if (chiave) {
    const trovata = await memoria.match(chiave).catch(() => undefined);
    const creata = Number(trovata?.headers.get(INTESTAZIONE_CREATA));
    if (trovata && Number.isFinite(creata) && ora - creata < TIENI_S * 1000) {
      const html = await trovata.text();
      const vecchia = ora - creata > FRESCA_MS;
      // In sottofondo: se il rinnovo non riesce resta quella di prima e ci riprova la visita seguente.
      if (vecchia && ctx?.waitUntil) ctx.waitUntil(costruisci().catch(() => undefined));
      return perIlVisitatore(html, trovata.headers, nonce, vecchia ? "memoria-vecchia" : "memoria");
    }
  }

  const { risposta, html } = await costruisci();
  if (html === null) {
    // Non si tiene (errore, rimando, pagina privata): passa com'è, con il nonce vero al posto del segnaposto.
    if (!(risposta.headers.get("content-type") ?? "").includes("text/html")) return risposta;
    const headers = new Headers(risposta.headers);
    headers.delete("content-length");
    return new Response((await risposta.text()).replaceAll(NONCE_SEGNAPOSTO, nonce), { status: risposta.status, statusText: risposta.statusText, headers });
  }
  return perIlVisitatore(html, risposta.headers, nonce, "nuova");
}
