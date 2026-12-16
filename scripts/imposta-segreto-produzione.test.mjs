// Prova di deploy/imposta-segreto-produzione.ps1 senza Cloudflare e con chiavi inventate. Nella copia cambiano solo gli
// indirizzi, le attese e la domanda della chiave (arriva da una variabile). Il comando di Cloudflare passa dall'npx vero di
// questo PC e trova un programma finto in node_modules: si prova anche che la chiave arrivi bene attraverso npx.
// Le credenziali di Cloudflare nell'ambiente sono inventate: nemmeno per sbaglio si tocca il sito vero.
// Il catalogo finto ha `siteTest` come la 1.0.263 e nessuna versione: qui la versione del gestionale non conta.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

const originale = readFileSync(path.resolve(import.meta.dirname, "../deploy/imposta-segreto-produzione.ps1"), "utf8");
const BUONA = "wr_inventata_buona-1234567890";
const DI_PROVA = "wr_inventata_prova-1234567890";
const PRIMA = "11111111-1111-4111-8111-111111111111";
const DOPO = "22222222-2222-4222-8222-222222222222";
const SALVA = "secret put WERENT_API_KEY --name werent-fleet-manager";

const FINTO = `
import { appendFileSync, existsSync, readFileSync } from "node:fs";
const a = process.argv.slice(2).join(" ");
const e = process.env;
if (a === "deployments status --name werent-fleet-manager --json") {
  if (e.PROVA_SCOLLEGATO) { console.error("non collegato"); process.exit(1); }
  const nuova = existsSync("comandi.log") && !e.PROVA_10215;
  console.log("avviso\\n" + JSON.stringify({ versions: [{ version_id: nuova ? "${DOPO}" : "${PRIMA}", percentage: 100 }] }));
  process.exit(0);
}
const chiave = readFileSync(0, "utf8").trim();
appendFileSync("comandi.log", a + " <- " + chiave + "\\n");
if (e.PROVA_10215 && a.startsWith("secret put")) {
  console.error("Secret edit failed. You attempted to modify a secret, but the latest version of your Worker isn't currently deployed. " + chiave);
  process.exit(1);
}
if (e.PROVA_ROTTO) { console.error("errore " + chiave); process.exit(1); }
`;

let server;
let base;
let dir;
let stato = 200;
const CATALOGO_263 = { protections: [{ id: "p1" }], rules: {} };
let catalogo = CATALOGO_263;
let programma = () => "index-AAAA";

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (!req.url.startsWith("/api/public/v1/config")) return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(`<title>Sito</title><script src="/assets/${programma()}.js"></script>`);
    const chiave = (req.headers.authorization ?? "").replace("Bearer ", "");
    const json = (n, x) => res.writeHead(n, { "content-type": "application/json" }).end(JSON.stringify(x));
    if (stato !== 200) return json(stato, { error: "guasto", message: chiave });
    if (chiave === BUONA) return json(200, { siteTest: false, ...catalogo });
    if (chiave === DI_PROVA) return json(200, { siteTest: true });
    return json(401, { error: "unauthorized", message: `chiave ${chiave} non valida` });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => new Promise((ok) => server.close(ok)));

beforeEach(() => {
  stato = 200;
  catalogo = CATALOGO_263;
  programma = () => "index-AAAA";
  // Uno spazio nel nome, come nella cartella vera.
  dir = mkdtempSync(path.join(os.tmpdir(), "segreto di prova-"));
  const copia = originale
    .replace(/Read-Host -AsSecureString "[^"]*"/, "ConvertTo-SecureString $env:PROVA_CHIAVE -AsPlainText -Force")
    .replaceAll(/Start-Sleep -Seconds \d+/g, "Start-Sleep -Seconds 0")
    .replace('$Sito = "https://www.werentsrl.com"', `$Sito = "${base}"`)
    .replace('$Gestionale = "https://gestionale.werentsrl.com"', `$Gestionale = "${base}"`);
  if (/Read-Host|= "https:/.test(copia)) throw new Error("nella copia c'è ancora una domanda o un indirizzo vero");
  const bin = path.join(dir, "node_modules/.bin");
  mkdirSync(path.join(dir, "deploy"));
  mkdirSync(bin, { recursive: true });
  writeFileSync(path.join(dir, "deploy/s.ps1"), copia);
  writeFileSync(path.join(dir, "package.json"), '{"name":"prova","private":true}');
  writeFileSync(path.join(dir, "finto.mjs"), FINTO);
  // Come npm: un file senza estensione (è quello che npx cerca) e il .cmd che Windows esegue.
  writeFileSync(path.join(bin, "wrangler"), "#!/bin/sh\nexit 1\n");
  writeFileSync(path.join(bin, "wrangler.cmd"), `@"${process.execPath}" "%~dp0..\\..\\finto.mjs" %*\r\n`);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const lancia = (chiave, env = {}) =>
  new Promise((ok) => {
    const figlio = execFile(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(dir, "deploy/s.ps1")],
      {
        // Da un'altra cartella, come farà il responsabile da quella del gestionale.
        cwd: os.tmpdir(),
        timeout: 60_000,
        env: { ...process.env, CLOUDFLARE_API_TOKEN: "inventato", CLOUDFLARE_ACCOUNT_ID: "inventato", npm_config_offline: "true", PROVA_CHIAVE: chiave, ...env },
      },
      (err, out, errOut) => ok({ rc: err ? err.code : 0, out: out + errOut }),
    );
    figlio.stdin.end();
  });
const comandi = () => (existsSync(path.join(dir, "comandi.log")) ? readFileSync(path.join(dir, "comandi.log"), "utf8") : "");

describe.skipIf(process.platform !== "win32")("imposta-segreto-produzione.ps1", { timeout: 90_000 }, () => {
  it("chiave buona: legge la versione online, prova la chiave, la salva e non la mostra", async () => {
    const r = await lancia(BUONA);
    expect(r.out).toContain("Fatto: chiave inserita");
    expect(r.out).toContain(`prima ${PRIMA}, adesso ${DOPO}. Pagine e programmi del sito uguali a prima.`);
    expect(r.rc).toBe(0);
    // Un solo comando che scrive: il segreto. Nessuna pubblicazione di codice.
    expect(comandi()).toBe(`${SALVA} <- ${BUONA}\n`);
    expect(r.out).not.toContain(BUONA);
    expect(r.out).not.toContain("AVVISO");
  });

  it.each([
    ["obbligatoria e nessuna da vendere", { protections: [], rules: { protectionRequired: true } }, "nessuno potrebbe prenotare"],
    ["non obbligatoria e nessuna da vendere", { protections: [], rules: {} }, "nessuna protezione da vendere online."],
    ["obbligatoria e una da vendere", { protections: [{ id: "p1" }], rules: { protectionRequired: true } }, null],
  ])("protezione %s: la chiave si salva comunque, con l'avviso se serve", async (_, c, avviso) => {
    catalogo = c;
    const r = await lancia(BUONA);
    expect(r.rc).toBe(0);
    expect(comandi()).toBe(`${SALVA} <- ${BUONA}\n`);
    if (avviso) expect(r.out).toMatch(new RegExp(`AVVISO: [^]*${avviso}`));
    else expect(r.out).not.toContain("AVVISO");
  });

  it.each([
    ["sconosciuta", "wr_inventata_sbagliata-12345", 200, "non la riconosce"],
    ["di prova", DI_PROVA, 200, "PROVA"],
    ["buona ma gestionale guasto", BUONA, 503, "ha risposto 503"],
    ["non è una chiave", "qualcosa-di-molto-lungo-123456", 200, "non sembra giusta"],
  ])("chiave %s: non si salva niente", async (_, chiave, n, motivo) => {
    stato = n;
    const r = await lancia(chiave);
    expect(r.rc).toBe(1);
    expect(r.out).toContain(motivo);
    expect(r.out).not.toContain(chiave);
    expect(comandi()).toBe("");
  });

  it("Cloudflare non collegato o librerie mancanti: si ferma e dice che cosa fare", async () => {
    const r = await lancia(BUONA, { PROVA_SCOLLEGATO: "1" });
    expect(r.rc).toBe(1);
    expect(r.out).toContain("Non riesco a leggere da Cloudflare");
    expect(comandi()).toBe("");
    rmSync(path.join(dir, "node_modules"), { recursive: true });
    const l = await lancia(BUONA);
    expect(l.rc).toBe(1);
    expect(l.out).toContain("Mancano le librerie");
  });

  it("se dopo il salvataggio il codice del sito fosse cambiato, se ne accorge", async () => {
    programma = () => (comandi() ? "index-BBBB" : "index-AAAA");
    const r = await lancia(BUONA);
    expect(r.rc).toBe(1);
    expect(r.out).toContain("risponde in modo diverso da prima");
    expect(r.out).toContain(PRIMA);
  });

  it("dopo un ritorno indietro (10215): la salva in una versione non messa online", async () => {
    const r = await lancia(BUONA, { PROVA_10215: "1" });
    expect(r.rc).toBe(0);
    expect(r.out).toContain("prossima pubblicazione");
    expect(r.out).toContain(`prima ${PRIMA}, adesso ${PRIMA}`);
    expect(comandi()).toBe(`${SALVA} <- ${BUONA}\nversions ${SALVA} <- ${BUONA}\n`);
    expect(r.out).not.toContain(BUONA);
  });

  it("salvataggio non riuscito: 1, senza mostrare la chiave nemmeno se è nell'errore", async () => {
    const r = await lancia(BUONA, { PROVA_ROTTO: "1" });
    expect(r.rc).toBe(1);
    expect(r.out).toContain("errore (chiave)");
    expect(r.out).not.toContain(BUONA);
  });
});
