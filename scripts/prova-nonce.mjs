// Prova del nonce della CSP (revisione del 15/12/2026): nella pagina già compilata ogni <script> che il browser esegue
// deve avere il nonce scritto nella CSP, e il nonce deve cambiare a ogni richiesta. Se un aggiornamento di TanStack
// smettesse di scriverlo, la pagina resterebbe ferma: qui lo si vede prima di pubblicare.
// I controlli li usa anche scripts/prova-ingresso-anteprima.mjs, lanciata dallo script di pubblicazione dell'anteprima.
//
//   node scripts/prova-nonce.mjs                          la compilazione in .output (dopo `npm run build`)
//   node scripts/prova-nonce.mjs https://www.esempio.it   un sito aperto a tutti, dopo la pubblicazione
//   node scripts/prova-nonce.mjs --console                stampa il controllo da incollare nella console del browser
//
// L'anteprima è dietro l'accesso del gestionale: da fuori si vede solo il rimando, quindi da qui non si può controllare
// senza il cookie di accesso, che è un segreto e non si chiede. Per questo c'è `--console`: lo si incolla nella console
// di una pagina dell'anteprima già aperta, il browser usa il suo accesso e nessuno lo copia da nessuna parte.
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const PAGINE = ["/", "/en", "/ar/aziende", "/aiuto/cauzione", "/accedi", "/prenota/auto"];

/** Problemi di una pagina: `[]` se è a posto. Funziona anche nella console del browser: niente import qui dentro. */
export function problemiNonce(html, csp) {
  const nonce = /'nonce-([^']+)'/.exec(csp ?? "")?.[1];
  if (!nonce) return { nonce: null, script: 0, problemi: ["la CSP non ha il nonce"] };
  const problemi = [];
  let script = 0;
  for (const m of html.matchAll(/<script\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    const attributo = (n) => new RegExp(`(?:^|\\s)${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(m[1])?.slice(1).find((x) => x !== undefined);
    const tipo = (attributo("type") ?? "").trim().toLowerCase();
    // I dati (application/ld+json, application/json, speculationrules) il browser non li esegue.
    if (tipo && !["module", "text/javascript", "application/javascript"].includes(tipo)) continue;
    script++;
    if (attributo("nonce") !== nonce) problemi.push(`script senza il nonce giusto: ${m[0].slice(0, 140)}`);
  }
  if (!script) problemi.push("nessuno script nella pagina: non è la pagina del sito");
  return { nonce, script, problemi };
}

/** Chiede ogni pagina due volte; `chiedi(percorso)` dà `{ stato, csp, html }`. Restituisce l'elenco degli esiti. */
export async function controllaNonce(chiedi, pagine = PAGINE) {
  const esiti = [];
  const visti = new Set();
  for (const p of pagine)
    for (const giro of [1, 2]) {
      const r = await chiedi(p);
      const { nonce, script, problemi } = problemiNonce(r.html, r.csp);
      if (r.stato !== 200) problemi.unshift(`risposta ${r.stato}`);
      if (nonce && visti.has(nonce)) problemi.push("nonce uguale a quello di un'altra risposta");
      visti.add(nonce);
      esiti.push({ ok: problemi.length === 0, testo: `nonce ${p} (${giro}): ${script} script${problemi.length ? ` — ${problemi.join("; ")}` : ""}` });
    }
  return esiti;
}

const daRisposta = async (r) => ({ stato: r.status, csp: r.headers.get("content-security-policy"), html: await r.text() });

/** Il Worker compilato chiamato come fa Cloudflare, con l'indirizzo del sito vero: in locale la CSP non si mette. */
async function dallaCompilazione(cartella) {
  const ingresso = path.resolve(cartella, "server", "index.mjs");
  if (!existsSync(ingresso)) throw new Error(`manca ${ingresso}: prima npm run build`);
  for (const k of ["ANTEPRIMA", "WERENT_API_KEY"]) delete process.env[k];
  // Il gestionale non serve: le pagine devono uscire anche quando non risponde, e qui non si chiama nessuno.
  globalThis.fetch = async () => Response.json({ error: "prova" }, { status: 503 });
  const worker = (await import(pathToFileURL(ingresso).href)).default;
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const env = { ASSETS: { fetch: async () => new Response("non trovato", { status: 404 }) } };
  return async (p) => daRisposta(await worker.fetch(new Request(`https://www.werentsrl.com${p}`), env, ctx));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const scelta = process.argv[2] ?? ".output";
  if (scelta === "--console") {
    console.log(`(async () => {
${problemiNonce}
const PAGINE = ${JSON.stringify(PAGINE)};
const daRisposta = ${daRisposta};
${controllaNonce}
console.table(await controllaNonce(async (p) => daRisposta(await fetch(p, { cache: "no-store" }))));
})();`);
  } else {
    const remoto = /^https:\/\//.test(scelta);
    const chiedi = remoto
      ? async (p) => daRisposta(await fetch(new URL(p, scelta), { redirect: "manual" }))
      : await dallaCompilazione(scelta);
    const esiti = await controllaNonce(chiedi);
    for (const e of esiti) console.log(`${e.ok ? "ok  " : "NO  "} ${e.testo}`);
    const bene = esiti.every((e) => e.ok);
    console.log(bene ? "PROVA DEL NONCE RIUSCITA." : "PROVA DEL NONCE NON RIUSCITA.");
    process.exit(bene ? 0 : 1);
  }
}
