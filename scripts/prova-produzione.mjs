// Prove del sito NUOVO in produzione (messa online decisa dal responsabile il 16/12/2026).
//   node scripts/prova-produzione.mjs .output                    prima di pubblicare: il Worker compilato, gestionale finto
//   node scripts/prova-produzione.mjs https://www.werentsrl.com  dopo: il sito online, con il gestionale vero (solo GET)
//   node scripts/prova-produzione.mjs gestionale                 prima, anche con -Prova: /config del gestionale vero (solo GET),
//                                                                con la chiave in WERENT_API_KEY; senza chiave esce con 2
//   … --prenotazioni-spente-ok                                   accetta «chiamaci o scrivici» al posto del pagamento
//   … --entro=300                                                secondi in tutto: oltre, SITO ROTTO (esce con 1)
// Esce con 0 tutto a posto, 1 SITO ROTTO, 2 GESTIONALE NON PRONTO (il sito va, ma non si può cercare o prenotare).
// La lancia deploy/pubblica-produzione.ps1, che con 1 o 2 torna da sola alla versione di prima.
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITO = "https://www.werentsrl.com";
// (18/12/2026, regola B2 di Alessio Biddiri) Dentro ci sono le pagine a cui puntano gli annunci: sempre 200.
export const PAGINE = ["/", "/furgoni", "/mensile", "/sedi", "/sedi/cag", "/sedi/lin", "/aziende", "/contatti", "/aiuto", "/condizioni-generali", "/en", "/en/furgoni", "/en/sedi/cag", "/en/sedi/lin", "/ar/sedi/cag"];

/** [chiesto, atteso]: 301 con i parametri della pubblicità conservati. La tabella intera è provata in rimandi.test.ts. */
export const RIMANDI = [
  ["/flotta?gclid=prova&utm_source=google", "/?gclid=prova&utm_source=google"],
  ["/flotta?class=van&gclid=prova", "/furgoni?class=van&gclid=prova"],
  // (18/12/2026, tabella A4 di Alessio Biddiri) Gli annunci in corso: sede già scelta, inglese, furgoni.
  ["/prenota?from=CAG&gclid=prova", "/sedi/cag?da=CAG&gclid=prova"],
  ["/prenota?from=LIN&gclid=TEST", "/sedi/lin?da=LIN&gclid=TEST"],
  ["/prenota?from=LIN&utm_content=lin_eng&gclid=TEST", "/en/sedi/lin?da=LIN&utm_content=lin_eng&gclid=TEST"],
  ["/prenota?from=CAG&class=business&gclid=TEST", "/furgoni?da=CAG&class=business&gclid=TEST"],
  ["/prenota?gclid=prova", "/?gclid=prova"],
  ["/milano/linate", "/sedi/lin"],
  ["/milan/linate?gclid=TEST", "/en/sedi/lin?gclid=TEST"],
  ["/furgoni/linate?gclid=TEST", "/furgoni?da=LIN&gclid=TEST"],
  ["/veicoli-commerciali?ref=mensile", "/mensile?ref=mensile"],
  ["/noleggio-auto?gclid=prova", "/?gclid=prova"],
  ["/noleggio-van?gclid=prova", "/furgoni?gclid=prova"],
  ["/noleggio-veicoli-commerciali?gclid=prova", "/furgoni?gclid=prova"],
  ["/veicoli-commerciali", "/furgoni"],
  ["/business?gclid=prova", "/aziende?gclid=prova"],
  ["/dove-siamo", "/"],
  // Pagine di prima dello staff e dell'area clienti: chiuse, alla home.
  ["/auth", "/"],
  ["/gestionale", "/"],
  ["/gestionale/utenti", "/"],
  ["/area-clienti/accedi", "/"],
  ["https://werentsrl.com/", `${SITO}/`],
  ["http://www.werentsrl.com/contatti", `${SITO}/contatti`],
];

const giorno = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
/** Più sedi e date: una sede chiusa per stagione o piena non vuol dire che il gestionale non risponde. */
export const ricerche = () =>
  [["CAG", 30], ["LIN", 30], ["CAG", 60], ["OLB", 150]].map(
    ([sede, n]) => `/prenota/auto?da=${sede}&dal=${giorno(n)}&oraDal=10:00&al=${giorno(n + 3)}&oraAl=10:00`,
  );

/** Che cosa dice la pagina delle auto: «prezzi», «senza-auto», «prova», «non-risponde» oppure «rotta». */
export function leggiRicerca(stato, html) {
  if (stato !== 200 || !html.includes('id="contenuto"')) return "rotta";
  // (18/12/2026) Si cerca il nastro NELLA PAGINA, non il suo nome: dal 17/12 gli stili sono scritti dentro la pagina e il nome della
  // classe c'è sempre. Il primo via del 18/12 si è fermato per questo, con la chiave giusta.
  if (html.includes('class="nastro-prenotazione-prova"') || /siteTest:!0/.test(html)) return "prova";
  if (/class="auto__prezzo"/.test(html)) return "prezzi";
  if (/class="vuoto"/.test(html)) return "senza-auto";
  return "non-risponde";
}

/** Prenotazioni e pagamenti veri accesi nel gestionale? Si legge dal catalogo scritto nella pagina. */
export function leggiPrenotazioni(html) {
  const m = /onlineBooking:(?:\$R\[\d+\]=)?\{enabled:!([01]),live:!([01]),mode:"(\w+)"\}/.exec(html);
  if (!m) return "illeggibili";
  if (m[1] !== "0") return "spente";
  return m[3] === "live" && m[2] === "0" ? "accese" : "senza-pagamenti-veri";
}

export const FRANCHIGIE_MANCANTI =
  "protezione obbligatoria ma nessuna vendibile: online non si conclude nessuna prenotazione. Compilare le franchigie in Tariffe → Protezioni";

/** (16/12/2026, gestionale 1.0.271) Senza franchigie il gestionale non dà nessuna protezione: si legge dal catalogo nella pagina. */
export const mancanoFranchigie = (html) => /protectionRequired:!0/.test(html) && /protections:(?:\$R\[\d+\]=)?\[\]/.test(html);

/** Lo stesso controllo sul `/config` vero, prima di pubblicare. Restituisce i problemi; mai la chiave nei messaggi. */
export async function controllaGestionale(chiedi, base, chiave) {
  if (!chiave) return ["chiave assente (WERENT_API_KEY): franchigie NON verificate"];
  try {
    const r = await chiedi(`${base}/api/public/v1/config?lang=it`, { headers: { authorization: `Bearer ${chiave}` }, redirect: "manual", signal: AbortSignal.timeout(30_000) });
    if (r.status !== 200) return [`/config risponde ${r.status}: franchigie NON verificate`];
    const c = await r.json();
    if (!Array.isArray(c.protections)) return ["/config senza l'elenco delle protezioni: franchigie NON verificate"];
    return c.rules?.protectionRequired === true && c.protections.length === 0 ? [FRANCHIGIE_MANCANTI] : [];
  } catch {
    return ["il gestionale non risponde: franchigie NON verificate"];
  }
}

/**
 * `chiedi(indirizzo)` → Response senza seguire i rimandi. Restituisce { sito: [], gestionale: [], note: [] }: problemi del
 * sito, problemi del gestionale, cose da sapere.
 */
export async function controlla(chiedi, { prenotazioniSpenteOk = false, file = [] } = {}) {
  const sito = [];
  const gestionale = [];
  const note = [];
  const prendi = async (p) => {
    try {
      const r = await chiedi(p.startsWith("http") ? p : SITO + p);
      return { stato: r.status, h: r.headers, testo: await r.text() };
    } catch (e) {
      return { stato: 0, h: new Headers(), testo: "", motivo: e?.cause?.code ?? e?.message };
    }
  };
  const aperta = (p, r) => {
    if (r.stato !== 200) return sito.push(`${p}: risposta ${r.stato} ${r.h.get("location") ?? r.motivo ?? ""} (attesa 200)`), false;
    if (r.h.get("x-robots-tag")) sito.push(`${p}: X-Robots-Tag «${r.h.get("x-robots-tag")}»`);
    return true;
  };

  for (const p of PAGINE) {
    const r = await prendi(p);
    if (!aperta(p, r)) continue;
    if (/anteprima-riservata|anteprima-accesso/.test(r.testo)) sito.push(`${p}: c'è il cancello dell'anteprima`);
    if (/<meta[^>]+name="robots"[^>]+noindex/i.test(r.testo)) sito.push(`${p}: noindex nella pagina`);
    if (!r.testo.includes(`rel="canonical" href="${SITO}${p}"`)) sito.push(`${p}: canonical mancante o diverso`);
    const alternati = (r.testo.match(/rel="alternate" hrefLang="/gi) ?? []).length;
    if (alternati !== 10) sito.push(`${p}: ${alternati} hreflang (attesi 10)`);
  }

  const robots = await prendi("/robots.txt");
  // Cloudflare può aggiungere in cima le sue regole per i robot dell'IA: conta che Google sia ammesso e la sitemap giusta.
  if (aperta("/robots.txt", robots) && !(robots.testo.includes(`Sitemap: ${SITO}/sitemap.xml`) && /User-agent: Googlebot\r?\nAllow: \//.test(robots.testo)))
    sito.push("/robots.txt: non è quello del sito pubblico");
  const mappa = await prendi("/sitemap.xml");
  if (aperta("/sitemap.xml", mappa)) {
    const loc = [...mappa.testo.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    if (loc.length < 500 || loc.some((u) => !u.startsWith(`${SITO}/`))) sito.push(`/sitemap.xml: ${loc.length} indirizzi, o non tutti di ${SITO}`);
  }
  for (const p of file) aperta(p, await prendi(p));

  for (const [p, atteso] of RIMANDI) {
    const r = await prendi(p);
    const dove = r.h.get("location");
    if (r.stato !== 301 || !dove || new URL(dove, SITO).href !== new URL(atteso, SITO).href) sito.push(`${p}: ${r.stato} ${dove ?? r.motivo ?? ""} (atteso 301 ${atteso})`);
  }

  const esiti = [];
  for (const p of ricerche()) {
    const r = await prendi(p);
    const esito = leggiRicerca(r.stato, r.testo);
    esiti.push(`${p.slice(17, 20)} ${esito}`);
    if (esito === "rotta") {
      sito.push(`${p}: risposta ${r.stato}, pagina non riconosciuta`);
      break;
    }
    if (esito === "prova") {
      gestionale.push("la chiave è quella di PROVA (anteprima): serve la chiave del sito vero");
      break;
    }
    if (esito !== "prezzi") continue;
    if (mancanoFranchigie(r.testo)) gestionale.push(FRANCHIGIE_MANCANTI);
    const p2 = leggiPrenotazioni(r.testo);
    if (p2 === "accese") note.push("prenotazioni online accese, con pagamenti veri");
    else {
      const frase = {
        spente: "prenotazioni online SPENTE: prezzi visibili ma non si può prenotare (Impostazioni > Prenotazioni online dal sito)",
        "senza-pagamenti-veri": "pagamenti veri NON attivi (chiave Stripe di prova o «pagamenti reali» spenti)",
        illeggibili: "stato delle prenotazioni online non leggibile nella pagina",
      }[p2];
      (prenotazioniSpenteOk ? note : gestionale).push(frase);
    }
    break;
  }
  if (!sito.some((x) => x.startsWith("/prenota/auto")) && !esiti.some((e) => / (prezzi|prova)$/.test(e)))
    gestionale.push(`nessun prezzo dalla ricerca (${esiti.join(", ")}): chiave sbagliata o revocata, gestionale fermo, oppure nessun prezzo o auto per quelle date`);
  note.push(`ricerca: ${esiti.join(", ")}`);
  return { sito, gestionale, note };
}

/** Il Worker compilato, chiamato come fa Cloudflare, con il gestionale finto in un altro processo. */
async function dallaCompilazione(cartella) {
  const porta = 8097;
  const finto = spawn(process.execPath, [path.resolve(import.meta.dirname, "gestionale-finto.mjs")], {
    env: { ...process.env, PORT_FINTO: String(porta), WERENT_API_KEY: "wr_prova_chiave-finta" },
    stdio: "ignore",
  });
  process.on("exit", () => finto.kill());
  for (let i = 0; ; i++) {
    try {
      await fetch(`http://localhost:${porta}/__prova/stato`);
      break;
    } catch {
      if (i > 40) throw new Error("il gestionale finto non parte");
      await new Promise((f) => setTimeout(f, 250));
    }
  }
  Object.assign(process.env, { SITE_URL: SITO, ANTEPRIMA: "0", WERENT_API_URL: `http://localhost:${porta}`, WERENT_API_KEY: "wr_prova_chiave-finta" });
  const worker = (await import(pathToFileURL(path.resolve(cartella, "server", "index.mjs")).href)).default;
  const env = { ASSETS: { fetch: async () => new Response("non trovato", { status: 404 }) } };
  return (u) => worker.fetch(new Request(u), env, { waitUntil() {}, passThroughOnException() {} });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const scelta = process.argv[2] ?? ".output";
  if (scelta === "gestionale") {
    const problemi = await controllaGestionale(fetch, process.env.WERENT_API_URL ?? "https://gestionale.werentsrl.com", process.env.WERENT_API_KEY);
    for (const x of problemi) console.log(`NO    gestionale: ${x}`);
    console.log(problemi.length ? "GESTIONALE NON PRONTO." : "FRANCHIGIE A POSTO.");
    process.exit(problemi.length ? 2 : 0);
  }
  const online = scelta === SITO;
  if (!online && /^https?:/.test(scelta)) throw new Error(`si prova solo ${SITO} o una cartella compilata`);
  const entro = Number(process.argv.find((x) => x.startsWith("--entro="))?.slice(8));
  if (entro > 0)
    setTimeout(() => {
      console.log(`NO    sito: prove non finite in ${entro} secondi (sito o gestionale troppo lenti)\nSITO ROTTO.`);
      process.exit(1);
    }, entro * 1000).unref();
  const primo = (c, re) => `/${c}/${readdirSync(path.resolve(".output/public", c)).find((n) => re.test(n))}`;
  const { sito, gestionale, note } = online
    ? await controlla((u) => fetch(u, { redirect: "manual", headers: { "cache-control": "no-cache" }, signal: AbortSignal.timeout(30_000) }), {
        prenotazioniSpenteOk: process.argv.includes("--prenotazioni-spente-ok"),
        // Un file con il nome di QUESTA compilazione: dice che online c'è proprio questa versione.
        file: ["/llms.txt", primo("assets", /\.js$/)],
      })
    : await controlla(await dallaCompilazione(scelta), { prenotazioniSpenteOk: true });
  for (const x of note) console.log(`nota  ${x}`);
  for (const x of sito) console.log(`NO    sito: ${x}`);
  for (const x of gestionale) console.log(`NO    gestionale: ${x}`);
  console.log(sito.length ? "SITO ROTTO." : gestionale.length ? "GESTIONALE NON PRONTO." : "PROVE DELLA PRODUZIONE RIUSCITE.");
  process.exit(sito.length ? 1 : gestionale.length ? 2 : 0);
}
