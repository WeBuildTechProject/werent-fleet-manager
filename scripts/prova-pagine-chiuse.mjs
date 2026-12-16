// Prova sulla COMPILAZIONE: pagine dello staff e area clienti del sito di prima chiuse comunque si scriva l'indirizzo, e
// funzioni del server di prima non chiamabili (revisione del 16/12/2026). Nessuna rete: ogni uscita è un errore.
//   node scripts/prova-pagine-chiuse.mjs .output
// Esce con 0 tutto chiuso, 1 qualcosa si apre.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { toJSONAsync } from "seroval";

const SITO = "https://www.werentsrl.com";
const server = path.resolve(process.argv[2] ?? ".output", "server");
const uscite = [];
globalThis.fetch = async (u) => {
  uscite.push(String(u?.url ?? u));
  throw new Error("rete spenta nella prova");
};
Object.assign(process.env, { SITE_URL: SITO, ANTEPRIMA: "0", WERENT_API_URL: "http://localhost:9", WERENT_API_KEY: "wr_prova_chiave-finta" });
const worker = (await import(pathToFileURL(path.join(server, "index.mjs")).href)).default;
const env = { ASSETS: { fetch: async () => new Response("non trovato", { status: 404 }) } };
const chiedi = (u, init) => worker.fetch(new Request(u, init), env, { waitUntil() {}, passThroughOnException() {} });
const problemi = [];

let indirizzi = 0;
for (const p of ["/auth", "/gestionale", "/gestionale/utenti", "/area-clienti", "/area-clienti/accedi"]) {
  const prima = p.replace(/[a-z]/, (c) => `%${c.charCodeAt(0).toString(16)}`);
  const varianti = [
    p, `${p}/`, p.toUpperCase(), `/${p}`, `//${p}//`, `/.${p}`, `/x/..${p}`, `/x%2f..${p}`, `/%2e${p}`, prima, prima.replace("%", "%25"),
    prima.replace("%", "%2525"), p.replace("-", "%2D"), `/%2f${p.slice(1)}`, `/%5c${p.slice(1)}`, `/\\${p.slice(1)}`, `${p}%2f`, `${p}%5c`,
    `${p}%20`, `${p}/altro`, `/en${p}`, `/it${p}`, `/it/${p}`, `/it/%2f${p.slice(1)}`, `${p}%00`, `${p}%`,
  ];
  for (const v of varianti)
    for (const method of ["GET", "HEAD", "POST"]) {
      indirizzi++;
      let r = await chiedi(SITO + v, { method, ...(method === "POST" ? { body: "x" } : {}) });
      const dove = r.headers.get("location");
      if (dove && new URL(dove, SITO).origin !== SITO) problemi.push(`${method} ${v}: rimanda fuori dal sito (${dove})`);
      if (r.status === 301 && v.startsWith("/it")) r = await chiedi(new URL(dove, SITO).href, { method, ...(method === "POST" ? { body: "x" } : {}) });
      const testo = await r.text();
      const chiusa = (r.status === 301 && r.headers.get("location") === "/") || r.status === 400 || r.status === 404;
      if (!chiusa || /Accesso staff|Nuovo operatore|Accedi all&#x27;area clienti/.test(testo)) problemi.push(`${method} ${v}: ${r.status} ${r.headers.get("location") ?? ""}`);
    }
}

// Rotte chiamate da altri programmi nel sito di prima (lavori a orario, Stripe, email): 404 senza arrivare al loro codice.
for (const p of ["/api/public/cron/cargos", "/api/public/cron/notifications", "/api/public/stripe/webhook", "/lovable/email/auth/webhook", "/lovable/email/auth/preview", "/lovable/email/transactional/preview"])
  for (const v of [p, p.toUpperCase(), `/${p}`, p.replace("p", "%70"), p.replace("l", "%256c"), `${p}/`, `/x/..${p}`])
    for (const method of ["GET", "POST"]) {
      indirizzi++;
      const r = await chiedi(SITO + v, { method, headers: { authorization: "Bearer prova" }, ...(method === "POST" ? { body: "{}" } : {}) });
      if (r.status !== 404 || (await r.text()) !== "Non trovato") problemi.push(`${method} ${v}: ${r.status}`);
    }

// Ogni funzione del server che c'è nella compilazione, chiamata come fa la pagina.
const CORPO = JSON.stringify(await toJSONAsync({ data: {} }));
const elenco = readFileSync(path.join(server, readdirSync(server).find((f) => f.includes("start-server-fn-resolver"))), "utf8");
const DI_PRIMA = /^(booking|cargos|customer-portal|documents|fleet-ops|invoices|loyalty|notifications|payments|receipts|revenue|search|staff|verbali)\.functions-/;
let chiuse = 0;
let aperte = 0;
for (const [, id, nome, file] of elenco.matchAll(/"([0-9a-f]{64})": \{\s*functionName: "(\w+?)_createServerFn_handler",\s*importer: \(\) => import\("[^"]*\/([^"/]+)"\)/g)) {
  const prima = DI_PRIMA.test(file);
  const stati = [];
  for (const method of ["GET", "POST"]) {
    const r = await chiedi(`${SITO}/_serverFn/${id}`, {
      method,
      headers: { origin: SITO, "sec-fetch-site": "same-origin", "x-tsr-serverfn": "true", "content-type": "application/json" },
      ...(method === "POST" ? { body: CORPO } : {}),
    });
    stati.push(r.status);
  }
  // Il metodo sbagliato dà 405 a tutte; quello giusto deve dare 404 solo alle funzioni di prima.
  const bloccata = stati.includes(404) && stati.every((s) => s === 404 || s === 405);
  if (prima) chiuse++;
  else aperte++;
  if (bloccata !== prima) problemi.push(`funzione ${nome} (${file}): ${stati.join("/")} ${prima ? "ancora chiamabile" : "chiusa per errore"}`);
}
if (!chiuse || !aperte) problemi.push(`elenco delle funzioni non letto (${chiuse} di prima, ${aperte} del sito)`);
const fuori = uscite.filter((u) => !u.startsWith("http://localhost:9"));
if (fuori.length) problemi.push(`chiamate verso l'esterno: ${[...new Set(fuori.map((u) => new URL(u).origin))].join(", ")}`);

for (const x of problemi) console.log(`NO    ${x}`);
console.log(`${indirizzi} indirizzi, ${chiuse} funzioni di prima chiuse, ${aperte} del sito aperte. ${problemi.length ? "NON RIUSCITA." : "TUTTO CHIUSO."}`);
process.exit(problemi.length ? 1 : 0);
