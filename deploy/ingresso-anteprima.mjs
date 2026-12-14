// Ingresso del Worker dell'ANTEPRIMA (revisione del 14/12/2026, punto ALTO). Lo copia in `.output/server/` e lo mette
// come `main` solo `deploy/pubblica-anteprima-auto.ps1`: il sito vero usa `index.mjs` di nitro come prima.
//
// Perché serve: nitro aggiunge a ogni risposta di /assets/** «cache-control: public, max-age=31536000, immutable» (regola
// della compilazione, applicata DOPO src/server.ts), anche al 302 del cancello verso l'accesso del gestionale. Il browser
// terrebbe quel rimando per un anno (dopo l'accesso i file di /assets continuerebbero a rimandare all'accesso) e i file
// riservati diventerebbero «pubblici» per le cache intermedie. Qui, dopo nitro, ogni risposta dell'anteprima torna
// «private, no-store», come vuole src/server.ts (withSecurityHeaders).
//
// Il cancello NON è qui: sta in src/server.ts (src/lib/anteprima.ts). Che giri prima dei file lo garantiscono
// `assets.run_worker_first` e il collegamento ASSETS_ANTEPRIMA, che nitro non conosce (vedi lo script di pubblicazione).
//
// (revisione del 14/12/2026, secondo giro) Anche le intestazioni di sicurezza minime: alcune risposte le dà nitro prima di
// src/server.ts (per esempio 400 su un indirizzo malformato come «/%»), senza noindex, nosniff né CSP. Qui, dopo nitro,
// ogni risposta ha sempre «noindex, nofollow» e «nosniff»; se manca la CSP (che src/server.ts mette completa) se ne mette
// una minima che vieta di includere l'anteprima in pagine di altri siti (frame-ancestors).
// Prova: scripts/prova-ingresso-anteprima.mjs.
import nitro from "./index.mjs";

const NESSUNA_CACHE = "private, no-store";
const NOINDEX = "noindex, nofollow";
const CSP_MINIMA = "frame-ancestors 'self'; base-uri 'self'; object-src 'none'";

export default {
  ...nitro,
  async fetch(request, env, ctx) {
    const risposta = await nitro.fetch(request, env, ctx);
    const headers = new Headers(risposta.headers);
    headers.set("cache-control", NESSUNA_CACHE);
    headers.set("x-robots-tag", NOINDEX);
    headers.set("x-content-type-options", "nosniff");
    if (!headers.has("content-security-policy")) headers.set("content-security-policy", CSP_MINIMA);
    if (!headers.has("x-frame-options")) headers.set("x-frame-options", "SAMEORIGIN");
    return new Response(risposta.body, { status: risposta.status, statusText: risposta.statusText, headers });
  },
};
