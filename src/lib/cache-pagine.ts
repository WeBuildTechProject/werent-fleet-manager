/**
 * (18/12/2026, richiesta di Alessio Biddiri A1: errori 503 «error code: 1102») Le pagine pubbliche tenute nella memoria di
 * Cloudflare (Cache API). Prima ogni richiesta rifaceva tutta la pagina sul server: 160 KB di HTML, 7–15 ms di calcolo già
 * su un PC veloce, cioè al limite che Cloudflare concede a una richiesta; circa una su quattro finiva in 503.
 * Adesso la pagina si costruisce una volta e si riusa:
 *   - fino a 15 minuti è «fresca» e si serve così com'è;
 *   - dopo, fino a 24 ore, si serve ancora quella in memoria (il visitatore non aspetta e non rischia l'errore) e intanto
 *     se ne prepara una nuova in sottofondo: la visita seguente trova quella nuova. Su una pagina poco visitata il primo
 *     visitatore del mattino può quindi vedere i prezzi «da» e le date proposte calcolati il giorno prima (la ricerca
 *     propone il ritiro tra due giorni: resta una data futura). I prezzi veri sono quelli del percorso di prenotazione,
 *     che non passa mai da qui.
 * La chiave non comprende i parametri degli annunci (gclid, utm_…) né altri parametri, tranne la sede `da`: la pagina è
 * la stessa per tutti, e i parametri li legge il browser dall'indirizzo. Il nonce della CSP resta uno per risposta: in
 * memoria c'è un segnaposto, diverso a ogni costruzione.
 * Mai in memoria: pagine private, anteprima, risposte con cookie, errori, rimandi, pagine costruite mentre il gestionale
 * non rispondeva (uscirebbero senza sedi né prezzi per ore).
 * (revisione indipendente del 18/12/2026: rilievi A1, M1, M2, M3, M4)
 */

export const FRESCA_MS = 15 * 60_000;
/** Quanto la tiene Cloudflare al massimo (poi la butta da sé). */
export const TIENI_S = 24 * 3600;
/** La mette chi costruisce la pagina quando mancava un dato del gestionale: quella pagina non si tiene. */
export const INTESTAZIONE_INCOMPLETA = "x-werent-incompleta";

const INTESTAZIONE_CREATA = "x-werent-creata";
const INTESTAZIONE_CC = "x-werent-cc";
const INTESTAZIONE_SEGNAPOSTO = "x-werent-segnaposto";
/** L'unico parametro che le pagine pubbliche leggono sul server (bottone WhatsApp della sede): codice di tre lettere. */
const SEDE = /^[A-Za-z]{3}$/;

export type MemoriaPagine = { match(chiave: string): Promise<Response | undefined>; put(chiave: string, risposta: Response): Promise<void> };
export type Contesto = { waitUntil?: (p: Promise<unknown>) => void } | null | undefined;

/**
 * Indirizzo che si dà al rendering e base della chiave: senza i parametri degli annunci e senza gli altri, che sul server
 * non servono (elenco chiuso: un parametro qualunque non crea una pagina in più da costruire e tenere).
 */
export function perIlRendering(url: URL): URL {
  const pulito = new URL(url.toString());
  const da = url.searchParams.getAll("da");
  pulito.search = "";
  pulito.hash = "";
  // In maiuscolo, come la legge il browser (src/lib/sito/whatsapp.ts): `?da=lin` e `?da=LIN` sono la stessa pagina.
  if (da.length === 1 && SEDE.test(da[0]!)) pulito.searchParams.set("da", da[0]!.toUpperCase());
  return pulito;
}

/**
 * `percorso`: quello decodificato (`percorsoSicuro`), così `/%63ontatti` e `/contatti` sono la stessa pagina. Ogni pezzo
 * è ricodificato per intero: un `#` o un `?` scritti con le percentuali non diventano la chiave di un'altra pagina
 * (seconda revisione del 18/12/2026, N1).
 */
export function chiavePagina(url: URL, build: string, percorso = url.pathname): string {
  const codificato = percorso.split("/").map(encodeURIComponent).join("/");
  return `https://www.werentsrl.com/__pagine/${encodeURIComponent(build)}${codificato}${perIlRendering(url).search}`;
}

/** Si può tenere solo una pagina riuscita, completa, HTML, senza cookie e che il sito non ha dichiarato privata. */
export function daTenere(risposta: Response): boolean {
  if (risposta.status !== 200) return false;
  if (!(risposta.headers.get("content-type") ?? "").includes("text/html")) return false;
  if (risposta.headers.has("set-cookie") || risposta.headers.has(INTESTAZIONE_INCOMPLETA)) return false;
  return !/private|no-store/i.test(risposta.headers.get("cache-control") ?? "");
}

/** Un rimando verso il sito stesso riprende i parametri tolti per il rendering (gclid, utm_…): mai persi per strada. */
export function rimandoConParametri(location: string, url: URL): string {
  let meta: URL;
  try {
    meta = new URL(location, url);
  } catch {
    return location;
  }
  // `/.//altro.sito` diventerebbe `//altro.sito`, cioè un altro sito: si lascia com'è.
  if (meta.origin !== url.origin || meta.pathname.startsWith("//")) return location;
  const presenti = new Set(meta.searchParams.keys());
  for (const [k, v] of url.searchParams) if (!presenti.has(k)) meta.searchParams.append(k, v);
  return /^https?:/i.test(location) ? meta.toString() : meta.pathname + meta.search + meta.hash;
}

function perIlVisitatore(html: string, intestazioni: Headers, segnaposto: string, nonce: string, stato: "nuova" | "memoria" | "memoria-vecchia"): Response {
  const headers = new Headers(intestazioni);
  const cc = headers.get(INTESTAZIONE_CC);
  for (const h of [INTESTAZIONE_CC, INTESTAZIONE_CREATA, INTESTAZIONE_SEGNAPOSTO, INTESTAZIONE_INCOMPLETA, "content-length", "age"]) headers.delete(h);
  if (cc !== null) {
    if (cc) headers.set("cache-control", cc);
    else headers.delete("cache-control");
  }
  headers.set("x-werent-pagina", stato);
  return new Response(segnaposto ? html.replaceAll(segnaposto, nonce) : html, { status: 200, headers });
}

/**
 * Pagine che questo processo sta già rinnovando, con l'ora di partenza: dieci visite insieme a una pagina vecchia fanno
 * un rinnovo solo. Dopo un minuto il segno non vale più: un rinnovo troncato da Cloudflare non blocca i successivi.
 */
const inRinnovo = new Map<string, number>();
const RINNOVO_MS = 60_000;

/**
 * `rendi(indirizzo, segnaposto)` costruisce la pagina mettendo `segnaposto` come nonce degli script. Restituisce la
 * risposta per il visitatore, con il suo nonce. Se la memoria non risponde (errore di Cloudflare) si va avanti come prima.
 */
export async function conMemoriaPagine(opzioni: {
  url: URL;
  /** Percorso decodificato. */
  percorso?: string;
  build: string;
  nonce: string;
  /** Un nonce nuovo a ogni chiamata: fa da segnaposto nella pagina che si costruisce. */
  nuovoSegnaposto: () => string;
  memoria: MemoriaPagine;
  ctx: Contesto;
  rendi: (indirizzo: URL, segnaposto: string) => Promise<Response>;
  ora?: number;
  /** Attesa prima del rinnovo in sottofondo, per lasciar partire la risposta al visitatore (0 nelle prove). */
  attesaRinnovoMs?: number;
}): Promise<Response> {
  const { url, build, nonce, memoria, ctx, rendi } = opzioni;
  const ora = opzioni.ora ?? Date.now();
  const chiave = chiavePagina(url, build, opzioni.percorso);
  const pulito = perIlRendering(url);

  const costruisci = async (): Promise<{ risposta: Response; html: string | null; segnaposto: string }> => {
    const segnaposto = opzioni.nuovoSegnaposto();
    const risposta = await rendi(pulito, segnaposto);
    if (!daTenere(risposta)) return { risposta, html: null, segnaposto };
    const html = await risposta.text();
    const headers = new Headers(risposta.headers);
    headers.delete("content-length");
    headers.set(INTESTAZIONE_CC, headers.get("cache-control") ?? "");
    headers.set(INTESTAZIONE_CREATA, String(opzioni.ora ?? Date.now()));
    headers.set(INTESTAZIONE_SEGNAPOSTO, segnaposto);
    headers.set("cache-control", `public, max-age=${TIENI_S}`);
    const salva = memoria.put(chiave, new Response(html, { status: 200, headers })).catch(() => undefined);
    if (ctx?.waitUntil) ctx.waitUntil(salva);
    else await salva;
    return { risposta, html, segnaposto };
  };

  const trovata = await memoria.match(chiave).catch(() => undefined);
  const creata = Number(trovata?.headers.get(INTESTAZIONE_CREATA) ?? Number.NaN);
  const segnapostoTrovato = trovata?.headers.get(INTESTAZIONE_SEGNAPOSTO) ?? "";
  if (trovata && segnapostoTrovato && Number.isFinite(creata) && ora - creata < TIENI_S * 1000) {
    const html = await trovata.text();
    const vecchia = ora - creata > FRESCA_MS;
    const adesso = Date.now();
    if (vecchia && ctx?.waitUntil && !((inRinnovo.get(chiave) ?? 0) > adesso - RINNOVO_MS)) {
      inRinnovo.set(chiave, adesso);
      const attesa = opzioni.attesaRinnovoMs ?? 50;
      // In sottofondo e dopo che la risposta è partita: se il rinnovo non riesce (o la pagina esce incompleta) resta
      // quella di prima e ci riprova una visita seguente.
      ctx.waitUntil(
        new Promise((fatto) => setTimeout(fatto, attesa))
          .then(costruisci)
          .catch(() => undefined)
          .finally(() => inRinnovo.delete(chiave)),
      );
    }
    return perIlVisitatore(html, trovata.headers, segnapostoTrovato, nonce, vecchia ? "memoria-vecchia" : "memoria");
  }

  const { risposta, html, segnaposto } = await costruisci();
  if (html !== null) return perIlVisitatore(html, risposta.headers, segnaposto, nonce, "nuova");
  // Non si tiene (errore, rimando, pagina incompleta): passa com'è, con il nonce vero al posto del segnaposto.
  const headers = new Headers(risposta.headers);
  headers.delete(INTESTAZIONE_INCOMPLETA);
  const location = headers.get("location");
  if (location && risposta.status >= 300 && risposta.status < 400) headers.set("location", rimandoConParametri(location, url));
  if (!(headers.get("content-type") ?? "").includes("text/html")) return new Response(risposta.body, { status: risposta.status, statusText: risposta.statusText, headers });
  headers.delete("content-length");
  return new Response((await risposta.text()).replaceAll(segnaposto, nonce), { status: risposta.status, statusText: risposta.statusText, headers });
}
