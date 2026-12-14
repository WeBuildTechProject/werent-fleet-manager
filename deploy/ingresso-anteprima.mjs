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
// Prova: scripts/prova-ingresso-anteprima.mjs.
import nitro from "./index.mjs";

const NESSUNA_CACHE = "private, no-store";

export default {
  ...nitro,
  async fetch(request, env, ctx) {
    const risposta = await nitro.fetch(request, env, ctx);
    if (risposta.headers.get("cache-control") === NESSUNA_CACHE) return risposta;
    const headers = new Headers(risposta.headers);
    headers.set("cache-control", NESSUNA_CACHE);
    return new Response(risposta.body, { status: risposta.status, statusText: risposta.statusText, headers });
  },
};
