// Prova dei 301 delle pagine di prima sul SITO VERO (revisione del 14/12/2026, secondo giro), sulla compilazione.
// Uso, dopo `npm run build`:  node scripts/prova-redirect.mjs [cartella .output]
// Carica `.output/server/index.mjs` (il Worker generato da nitro, quello del sito vero, senza ANTEPRIMA) e lo chiama con
// l'indirizzo www.werentsrl.com, come farebbe Cloudflare. Le pagine di atterraggio di Google Ads e le altre pagine di
// prima devono rispondere 301 e TENERE i parametri (gclid, utm_*, e quelli della ricerca), così misurazione e
// campagne non perdono il clic. Esce con 1 se un controllo non torna.
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const OUT = path.resolve(process.argv[2] ?? ".output");
const SITO = "https://www.werentsrl.com";

/** [indirizzo chiesto, indirizzo atteso dopo il 301 (percorso e parametri, nello stesso ordine)] */
export const CASI = [
  ["/flotta?gclid=abc&utm_source=g", "/?gclid=abc&utm_source=g"],
  ["/flotta?class=van&gclid=Q7", "/furgoni?class=van&gclid=Q7"],
  ["/noleggio-van?gclid=X1", "/furgoni?gclid=X1"],
  ["/prenota?gclid=Z&pickup=OLB", "/?gclid=Z&pickup=OLB"],
  ["/noleggio-auto", "/"],
  ["/noleggio-auto?gclid=A1&utm_source=google&utm_medium=cpc&utm_campaign=sardegna", "/?gclid=A1&utm_source=google&utm_medium=cpc&utm_campaign=sardegna"],
  ["/noleggio-veicoli-commerciali", "/furgoni"],
  ["/noleggio-veicoli-commerciali?gclid=B2&utm_term=furgone%209%20posti", "/furgoni?gclid=B2&utm_term=furgone%209%20posti"],
];

let errori = 0;
const ok = (cond, testo) => {
  console.log(`${cond ? "ok  " : "NO  "} ${testo}`);
  if (!cond) errori++;
};

if (!existsSync(path.join(OUT, "server", "index.mjs"))) {
  console.log(`manca ${path.join(OUT, "server", "index.mjs")}: prima npm run build`);
  process.exit(1);
}
// Il sito vero: nessuna variabile dell'anteprima, indirizzo canonico del sito.
for (const k of ["ANTEPRIMA", "WERENT_API_URL", "WERENT_API_KEY"]) delete process.env[k];
process.env.SITE_URL = SITO;
const worker = (await import(pathToFileURL(path.join(OUT, "server", "index.mjs")).href)).default;
const file = { fetch: async () => new Response("non trovato", { status: 404 }) };
// Sul sito vero il collegamento dei file si chiama ASSETS (nell'anteprima cambia solo nella configurazione riscritta).
const env = { ASSETS: file };
const ctx = { waitUntil() {}, passThroughOnException() {} };

for (const [chiesto, atteso] of CASI) {
  const r = await worker.fetch(new Request(`${SITO}${chiesto}`), env, ctx);
  const loc = r.headers.get("location") ?? "";
  const dove = loc ? new URL(loc, SITO) : null;
  const ottenuto = dove ? `${dove.pathname}${dove.search}` : "(nessun rimando)";
  // Stesso percorso e stessi parametri, con gli stessi valori e nello stesso ordine. Lo spazio può arrivare come «+»
  // invece di «%20»: per Google Analytics e Google Ads è lo stesso valore.
  const att = new URL(atteso, SITO);
  const uguali =
    !!dove && dove.pathname === att.pathname && JSON.stringify([...dove.searchParams]) === JSON.stringify([...att.searchParams]);
  ok(
    r.status === 301 && dove?.origin === SITO && uguali,
    `${chiesto} → ${r.status} ${ottenuto}${uguali ? "" : ` (atteso 301 ${atteso})`}`,
  );
  ok(!(r.headers.get("x-robots-tag") ?? "").includes("noindex"), `${chiesto}: sito vero, nessun noindex sul rimando`);
}

if (errori) {
  console.log(`PROVA DEI REDIRECT NON RIUSCITA: ${errori} controlli falliti.`);
  process.exit(1);
}
console.log("PROVA DEI REDIRECT RIUSCITA.");
process.exit(0);
