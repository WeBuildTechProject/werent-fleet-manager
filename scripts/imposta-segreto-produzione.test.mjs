// Prova di deploy/imposta-segreto-produzione.ps1 senza Cloudflare e con chiavi inventate: nella copia il comando vero diventa
// «finto» e la chiave, invece che dalla tastiera, arriva da una variabile. La chiave non deve mai comparire nell'uscita.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

const originale = readFileSync(path.resolve(import.meta.dirname, "../deploy/imposta-segreto-produzione.ps1"), "utf8");
const BUONA = "wr_inventata_buona-1234567890";
const DI_PROVA = "wr_inventata_prova-1234567890";

const FINTO = `
import { appendFileSync, readFileSync } from "node:fs";
const a = process.argv.slice(2).join(" ");
const chiave = readFileSync(0, "utf8").trim();
appendFileSync("comandi.log", a + " <- " + chiave + "\\n");
if (process.env.PROVA_10215 && a.startsWith("cf secret put")) {
  console.error("Secret edit failed. You attempted to modify a secret, but the latest version of your Worker isn't currently deployed. " + chiave);
  process.exit(1);
}
if (process.env.PROVA_ROTTO) { console.error("errore " + chiave); process.exit(1); }
`;

let server;
let base;
let dir;
let stato = 200;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (!req.url.startsWith("/api/public/v1/config")) return res.writeHead(200).end("<title>Sito</title>");
    const chiave = (req.headers.authorization ?? "").replace("Bearer ", "");
    const json = (n, x) => res.writeHead(n, { "content-type": "application/json" }).end(JSON.stringify(x));
    if (stato !== 200) return json(stato, { error: "guasto", message: chiave });
    if (chiave === BUONA) return json(200, { siteTest: false });
    if (chiave === DI_PROVA) return json(200, { siteTest: true });
    return json(401, { error: "unauthorized", message: `chiave ${chiave} non valida` });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => new Promise((ok) => server.close(ok)));

beforeEach(() => {
  stato = 200;
  dir = mkdtempSync(path.join(os.tmpdir(), "segreto-"));
  const copia = originale
    .replaceAll("& npx wrangler ", "& .\\finto.cmd cf ")
    .replace(/Read-Host -AsSecureString "[^"]*"/, "ConvertTo-SecureString $env:PROVA_CHIAVE -AsPlainText -Force")
    .replaceAll(/Start-Sleep -Seconds \d+/g, "Start-Sleep -Seconds 0")
    .replace('$Sito = "https://www.werentsrl.com"', `$Sito = "${base}"`)
    .replace('$Gestionale = "https://gestionale.werentsrl.com"', `$Gestionale = "${base}"`);
  if (/& npx|Read-Host|= "https:/.test(copia)) throw new Error("nella copia c'è ancora un comando o un indirizzo vero");
  mkdirSync(path.join(dir, "deploy"));
  writeFileSync(path.join(dir, "deploy/s.ps1"), copia);
  writeFileSync(path.join(dir, "finto.mjs"), FINTO);
  writeFileSync(path.join(dir, "finto.cmd"), `@"${process.execPath}" "%~dp0finto.mjs" %*\r\n`);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const lancia = (chiave, env = {}) =>
  new Promise((ok) => {
    const figlio = execFile(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(dir, "deploy/s.ps1")],
      { cwd: dir, timeout: 60_000, env: { ...process.env, PROVA_CHIAVE: chiave, ...env } },
      (err, out, errOut) => ok({ rc: err ? err.code : 0, out: out + errOut }),
    );
    figlio.stdin.end();
  });
const comandi = () => (existsSync(path.join(dir, "comandi.log")) ? readFileSync(path.join(dir, "comandi.log"), "utf8") : "");

describe.skipIf(process.platform !== "win32")("imposta-segreto-produzione.ps1", { timeout: 90_000 }, () => {
  it("chiave buona: la prova, la salva e non la mostra", async () => {
    const r = await lancia(BUONA);
    expect(r.out).toContain("Fatto: chiave inserita");
    expect(r.rc).toBe(0);
    expect(comandi()).toBe(`cf secret put WERENT_API_KEY --name werent-fleet-manager <- ${BUONA}\n`);
    expect(r.out).not.toContain(BUONA);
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

  it("dopo un ritorno indietro (10215): la salva in una versione non messa online", async () => {
    const r = await lancia(BUONA, { PROVA_10215: "1" });
    expect(r.rc).toBe(0);
    expect(r.out).toContain("prossima pubblicazione");
    expect(comandi()).toContain(`cf versions secret put WERENT_API_KEY --name werent-fleet-manager <- ${BUONA}`);
    expect(r.out).not.toContain(BUONA);
  });

  it("salvataggio non riuscito: 1, senza mostrare la chiave nemmeno se è nell'errore", async () => {
    const r = await lancia(BUONA, { PROVA_ROTTO: "1" });
    expect(r.rc).toBe(1);
    expect(r.out).not.toContain(BUONA);
  });
});
