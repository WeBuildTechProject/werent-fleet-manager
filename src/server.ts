import "./lib/error-capture";

import { HOST_ANTEPRIMA, normalizzaSiteUrl, variabileServer } from "./lib/ambiente";
import {
  ROBOTS_NOINDEX,
  anteprimaPerRichiesta,
  cancelloAnteprima,
  conUtenteNellaPagina,
  fileStaticiAnteprima,
  percorsoDiFile,
  rispostaRobots,
} from "./lib/anteprima";
import { consumeLastCapturedError } from "./lib/error-capture";
import { INTESTAZIONE_INCOMPLETA, conMemoriaPagine, type MemoriaPagine } from "./lib/cache-pagine";
import { conLimite } from "./lib/limite-corpo";
import { datiMancati } from "./lib/sito/incompleta";
import { percorsoPrivato } from "./lib/percorsi-privati";
import { INTESTAZIONE_NONCE, nuovoNonce } from "./lib/nonce";
import { creaSitemap } from "./lib/sitemap";
import { renderErrorPage } from "./lib/error-page";
import { paginaChiusa, percorsoSicuro, rottaDiPrima } from "./lib/percorso-sicuro";
import { CACHE_RIMANDI, rimandoPaginaDiPrima } from "./lib/rimandi";
import { flussoCodiceDopo } from "./lib/precedenze";
import { linguaDaPercorso } from "./i18n/lingue";

/**
 * Header di sicurezza + CSP, applicati solo agli host di produzione (apex,
 * www e il sottodominio *.workers.dev di collaudo) per non rompere ambienti
 * di sviluppo/preview con hostname diversi.
 *
 * (audit del 15/12/2026) `script-src` con nonce e 'strict-dynamic': TanStack (dalla 1.168.61) scrive il nonce sui suoi
 * script (src/router.tsx). Partono solo gli script della pagina con il nonce e quelli che caricano loro (pezzi del sito,
 * tag di Google, Turnstile): uno script iniettato nell'HTML non parte. `https:` e 'unsafe-inline' li leggono solo i
 * browser vecchi che non conoscono i nonce; gli altri li ignorano. Le risposte che non sono pagine del router (errore
 * 500, pagine del cancello) non hanno script.
 */
const PRODUCTION_HOSTS = new Set(["www.werentsrl.com", "werentsrl.com"]);

/** Segno della compilazione (vite.config.ts): una pubblicazione nuova non riusa le pagine in memoria di quella prima. */
declare const __WERENT_BUILD__: string | undefined;
const BUILD = typeof __WERENT_BUILD__ === "string" ? __WERENT_BUILD__ : "locale";

/** Host con gli header di sicurezza completi: sito vero, anteprima (P0, 14/12/2026) e l'host di SITE_URL se impostato. */
function isSecuredHost(host: string, env: unknown): boolean {
  if (PRODUCTION_HOSTS.has(host) || host.endsWith(".workers.dev") || host === HOST_ANTEPRIMA) return true;
  const configured = variabileServer("SITE_URL", env);
  return configured ? new URL(normalizzaSiteUrl(configured)).hostname === host && host !== "localhost" : false;
}

// Domini del tag Google (GA4 + Google Ads + conversion linker), dalla guida CSP di Google Tag.
const GOOGLE_TAG_CONNECT = [
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
  "https://*.googletagmanager.com",
  "https://*.g.doubleclick.net",
  "https://*.google.com",
  "https://*.google.it",
  "https://www.googleadservices.com",
  "https://pagead2.googlesyndication.com",
].join(" ");

// (P5, 14/12/2026) Turnstile (verifica antispam di Cloudflare): la chiave pubblica la dà il gestionale in `/config`
// (1.0.256) e può accendersi senza ripubblicare il sito, quindi il suo dominio è sempre ammesso per i riquadri. Gli
// script da https sono già ammessi.
const TURNSTILE_FRAME = " https://challenges.cloudflare.com";

function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https: 'unsafe-inline'`,
    // Niente gestori scritti negli attributi (onclick=…): il sito non ne ha.
    "script-src-attr 'none'",
    // (P3, 14/12/2026) Caratteri serviti dal sito: niente più Google Fonts.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    // Google Analytics 4 e Google Ads (tag Google): senza questi domini gli invii di misurazione verrebbero bloccati.
    `connect-src 'self' ${GOOGLE_TAG_CONNECT}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    // RentHub (motore di prenotazione, iframe) e Google Maps (embed sede) —
    // gli unici due iframe di terze parti usati dal sito pubblico.
    `frame-src 'self' https://werentsardegna.renthubsoftware.com https://www.google.com https://td.doubleclick.net https://www.googletagmanager.com${TURNSTILE_FRAME}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "manifest-src 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

/** Applica gli header di sicurezza a ogni risposta sugli host di produzione (e dell'anteprima). */
function withSecurityHeaders(response: Response, request: Request, env: unknown, nonce = nuovoNonce()): Response {
  const headers = new Headers(response.headers);
  const host = new URL(request.url).hostname;
  const isProduction = isSecuredHost(host, env);

  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set(
    "permissions-policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  );
  headers.set("cross-origin-opener-policy", "same-origin");
  headers.set("cross-origin-resource-policy", "same-origin");
  headers.set("x-dns-prefetch-control", "off");
  headers.set("x-permitted-cross-domain-policies", "none");

  // (revisione del 18/12/2026, A2) Sul percorso decodificato, come lo legge il router: `/%70renota/…` è privato.
  const percorsoRichiesta = new URL(request.url).pathname;
  if (percorsoPrivato(percorsoSicuro(percorsoRichiesta) ?? percorsoRichiesta)) {
    headers.set("x-robots-tag", ROBOTS_NOINDEX);
    headers.set("cache-control", "private, no-store");
  }

  // Anteprima: nessuna pagina va indicizzata né tenuta in cache condivise, qualunque sia la risposta.
  if (anteprimaPerRichiesta(request, env)) {
    headers.set("x-robots-tag", ROBOTS_NOINDEX);
    headers.set("cache-control", "private, no-store");
  }

  // (16/12/2026) L'indirizzo tecnico di Cloudflare (*.workers.dev) è una copia del sito: mai nei motori di ricerca.
  if (host.endsWith(".workers.dev")) headers.set("x-robots-tag", ROBOTS_NOINDEX);

  if (isProduction) {
    headers.set("strict-transport-security", "max-age=63072000; includeSubDomains; preload");
    headers.set("x-frame-options", "SAMEORIGIN");
    headers.set("content-security-policy", contentSecurityPolicy(nonce));
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * (P2, 14/12/2026) L'italiano non ha prefisso: /it e /it/... vanno con un 301 alla stessa pagina senza prefisso.
 * Lo fa anche il router (src/routes/{-$lang}/route.tsx); qui risponde subito, prima del rendering.
 */
function italianPrefixRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  if (url.pathname !== "/it" && !url.pathname.startsWith("/it/")) return null;
  // (16/12/2026) Barre iniziali unite: /it//altro.sito diventava «//altro.sito», cioè un rimando a un sito qualunque.
  url.pathname = url.pathname.slice(3).replace(/^\/(?:[\\/]|%2f|%5c)+/i, "/") || "/";
  return new Response(null, { status: 301, headers: { location: url.pathname + url.search } });
}

/** Pagine del sito di prima → 301 alla pagina nuova (tabella in src/lib/rimandi.ts). */
function rimandoDiPrima(request: Request, percorso: string): Response | null {
  const nonTrovato = () => new Response("Non trovato", { status: 404, headers: { "cache-control": "no-store" } });
  if (rottaDiPrima(percorso)) return nonTrovato();
  if (request.method !== "GET" && request.method !== "HEAD") return paginaChiusa(percorso) ? nonTrovato() : null;
  const url = new URL(request.url);
  const location = paginaChiusa(percorso) ? `/${url.search}` : rimandoPaginaDiPrima(url, percorso);
  return location ? new Response(null, { status: 301, headers: { location, "cache-control": CACHE_RIMANDI } }) : null;
}

/** Redirect permanente all'indirizzo canonico: dall'apice al www e da http a https. */
function canonicalRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  if (!PRODUCTION_HOSTS.has(url.hostname)) return null;
  // (16/12/2026) http://www.werentsrl.com rispondeva 200 senza passare a https.
  if (url.hostname === "www.werentsrl.com" && url.protocol === "https:") return null;
  url.hostname = "www.werentsrl.com";
  url.protocol = "https:";
  return Response.redirect(url.toString(), 301);
}

/** Copia della richiesta (senza corpo) con un'intestazione in più; quella eventualmente mandata da fuori si perde. */
function conIntestazione(request: Request, nome: string, valore: string): Request {
  const headers = new Headers(request.headers);
  headers.set(nome, valore);
  return new Request(request.url, { method: request.method, headers, signal: request.signal, redirect: "manual" });
}

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response, request: Request): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(linguaDaPercorso(new URL(request.url).pathname)), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(richiesta: Request, env: unknown, ctx: unknown) {
    let request = richiesta;
    try {
      const redirect = canonicalRedirect(request);
      if (redirect) return redirect;

      // Corpi troppo grandi: 413 prima di leggerli e validarli (src/lib/limite-corpo.ts).
      const misurata = await conLimite(request);
      if (!misurata.ok) return withSecurityHeaders(misurata.risposta, request, env);
      request = misurata.request;

      // (revisione del 16/12/2026) Rimandi e blocchi decidono sul percorso decodificato, come fa il router.
      const percorso = percorsoSicuro(new URL(request.url).pathname);
      if (percorso === null) {
        const risposta = new Response("Indirizzo non valido", { status: 400, headers: { "cache-control": "no-store" } });
        return withSecurityHeaders(risposta, request, env);
      }

      // robots.txt prima del cancello: anche chi non entra nell'anteprima deve leggere «Disallow: /».
      if (new URL(request.url).pathname === "/robots.txt") {
        return withSecurityHeaders(rispostaRobots(env, request), request, env);
      }
      // Anteprima (ANTEPRIMA=1 o indirizzo dell'anteprima): solo chi è entrato con l'account del gestionale
      // (src/lib/anteprima.ts).
      const gate = await cancelloAnteprima(request, env);
      if (gate.tipo === "risposta") return withSecurityHeaders(gate.risposta, request, env);

      // (revisione del 14/12/2026, punto ALTO) File di public/ nell'anteprima: solo qui, dopo il cancello. Il
      // collegamento ASSETS_ANTEPRIMA c'è solo nell'anteprima (deploy/pubblica-anteprima-auto.ps1); sul sito vero i file
      // li serve Cloudflare prima del Worker, come sempre.
      const fileStatici = fileStaticiAnteprima(request, env);
      if (
        fileStatici &&
        (request.method === "GET" || request.method === "HEAD") &&
        percorsoDiFile(new URL(request.url).pathname)
      ) {
        const file = await fileStatici.fetch(request);
        if (file.status !== 404) return withSecurityHeaders(file, request, env);
      }

      const italian = italianPrefixRedirect(request);
      if (italian) return withSecurityHeaders(italian, request, env);
      const diPrima = rimandoDiPrima(request, percorso);
      if (diPrima) return withSecurityHeaders(diPrima, request, env);
      if (new URL(request.url).pathname === "/sitemap.xml") {
        const xml = creaSitemap(normalizzaSiteUrl(variabileServer("SITE_URL", env)));
        const sitemap = new Response(xml, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
        return withSecurityHeaders(sitemap, request, env);
      }

      const handler = await getServerEntry();
      // Solo per le pagine: le chiamate con un corpo (moduli, file) passano intatte.
      const nonce = nuovoNonce();
      const indirizzo = new URL(request.url);
      const conNonce = request.method === "GET" && isSecuredHost(indirizzo.hostname, env);
      const rendi = async (inoltrata: Request): Promise<Response> => {
        const risposta = await normalizeCatastrophicSsrResponse(await handler.fetch(inoltrata, env, ctx), request);
        // (notte del 15/12/2026) Anche nei passi della prenotazione: adesso auto e prezzi arrivano già nella pagina.
        if (risposta.body && (risposta.headers.get("content-type") ?? "").includes("text/html")) {
          const headers = new Headers(risposta.headers);
          headers.delete("content-length");
          return new Response(risposta.body.pipeThrough(flussoCodiceDopo()), { status: risposta.status, statusText: risposta.statusText, headers });
        }
        return risposta;
      };
      // (18/12/2026, errori 503) Pagine pubbliche del sito vero dalla memoria di Cloudflare: src/lib/cache-pagine.ts.
      const memoria = (globalThis as { caches?: { default?: MemoriaPagine } }).caches?.default;
      if (memoria && conNonce && gate.tipo === "libero" && PRODUCTION_HOSTS.has(indirizzo.hostname) && !percorsoPrivato(percorso)) {
        const pagina = await conMemoriaPagine({
          url: indirizzo,
          percorso,
          build: BUILD,
          nonce,
          nuovoSegnaposto: nuovoNonce,
          memoria,
          ctx: ctx as { waitUntil?: (p: Promise<unknown>) => void },
          // Senza cookie: la pagina in memoria è di tutti, non deve dipendere da chi la chiede per primo.
          rendi: async (pulito, segnaposto) => {
            const headers = new Headers(request.headers);
            headers.delete("cookie");
            headers.set(INTESTAZIONE_NONCE, segnaposto);
            const prima = datiMancati();
            const risposta = await rendi(new Request(pulito.toString(), { method: "GET", headers, redirect: "manual" }));
            // Il gestionale non ha risposto mentre si costruiva: la pagina esce, ma non resta in memoria.
            if (datiMancati() === prima) return risposta;
            const segnata = new Headers(risposta.headers);
            segnata.set(INTESTAZIONE_INCOMPLETA, "1");
            return new Response(risposta.body, { status: risposta.status, statusText: risposta.statusText, headers: segnata });
          },
        });
        return withSecurityHeaders(pagina, request, env, nonce);
      }
      let response = await rendi(conNonce ? conIntestazione(request, INTESTAZIONE_NONCE, nonce) : request);
      if (gate.tipo === "entra" && (response.headers.get("content-type") ?? "").includes("text/html")) {
        // Nome di chi è entrato, per il nastro dell'anteprima (solo nell'anteprima, pagine poco visitate).
        const html = conUtenteNellaPagina(await response.text(), gate.nome);
        const headers = new Headers(response.headers);
        headers.delete("content-length");
        response = new Response(html, { status: response.status, statusText: response.statusText, headers });
      }
      return withSecurityHeaders(response, request, env, nonce);
    } catch (error) {
      console.error(error);
      // (revisione del 14/12/2026, punto basso) Anche la pagina d'errore con gli header di sicurezza (e il noindex
      // dell'anteprima, che withSecurityHeaders mette da solo).
      const pagina = new Response(renderErrorPage(linguaDaPercorso(new URL(request.url).pathname)), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
      try {
        return withSecurityHeaders(pagina, request, env);
      } catch {
        // Se fallisse anche questo: almeno niente indicizzazione (una pagina d'errore non serve ai motori).
        pagina.headers.set("x-robots-tag", ROBOTS_NOINDEX);
        return pagina;
      }
    }
  },
};
