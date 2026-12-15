// Prova del controllo dopo il deploy dell'anteprima (deploy/pubblica-anteprima-auto.ps1, revisione del 14/12/2026,
// secondo giro): qualunque 2xx è «APERTA»; senza risposta il motivo c'è sempre; DNS esterno e IP forzato quando il nome
// non si risolve; si riprova fino al tempo massimo; esito 5 «pubblicata ma non verificata».
// Si estrae il blocco tra i due segni dello script e lo si fa girare in PowerShell contro un server locale.
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SCRIPT = path.resolve(import.meta.dirname, "../deploy/pubblica-anteprima-auto.ps1");
const testo = readFileSync(SCRIPT, "utf8");
const INIZIO = "# --- inizio controllo dell'anteprima";
const FINE = "# --- fine controllo dell'anteprima ---";
const blocco = testo.slice(testo.indexOf(INIZIO), testo.indexOf(FINE));

let server;
let porta;
let contaAlterna = 0;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const p = req.url ?? "/";
    if (p === "/gest") {
      res.writeHead(302, { location: "https://gestionale.werentsrl.com/anteprima-accesso?ritorno=%2F" });
      return res.end();
    }
    if (p === "/rif") return res.writeHead(403).end("<!-- anteprima-riservata -->");
    if (p === "/ok200") return res.writeHead(200).end("pagina");
    if (p === "/ok204") return res.writeHead(204).end();
    if (p === "/ok206") return res.writeHead(206).end("pezzo");
    if (p === "/err") return res.writeHead(500).end("errore");
    if (p === "/altrove") return res.writeHead(301, { location: "https://www.example.test/" }).end();
    // Prima 500, poi chiusa: serve per vedere che si riprova.
    if (p === "/alterna") {
      contaAlterna++;
      if (contaAlterna < 2) return res.writeHead(500).end();
      res.writeHead(302, { location: "https://gestionale.werentsrl.com/anteprima-accesso?ritorno=%2F" });
      return res.end();
    }
    res.writeHead(404).end();
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  porta = server.address().port;
});
afterAll(() => new Promise((ok) => server.close(ok)));

/** Esegue il blocco del controllo con le impostazioni date e poi `corpo`; restituisce le righe scritte. */
async function ps(impostazioni, corpo) {
  const codice = `$ErrorActionPreference = "Stop"\n${blocco}\n${impostazioni}\n${corpo}`;
  return await new Promise((ok, no) => {
    const figlio = execFile(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", "-"],
      { timeout: 90_000, encoding: "utf8" },
      (err, out, errOut) => (err ? no(new Error(`${err.message}\n${errOut}`)) : ok(out.split(/\r?\n/).filter(Boolean))),
    );
    figlio.stdin.end(codice);
  });
}

const suWindows = process.platform === "win32";

// (revisione del 15/12/2026, B7) Lettura della versione online con un comando finto: mai Cloudflare.
const bloccoVersione = testo.slice(testo.indexOf("# --- inizio lettura della versione online"), testo.indexOf("# --- fine lettura della versione online"));
const ID = "0a1b2c3d-0000-4000-8000-00000000abcd";
describe.skipIf(!suWindows)("versione online prima del deploy", () => {
  const leggi = (rc, out) => `$script:n = 0; function Passo($a, $b) { $script:n++; return @{ rc = ${rc}; out = '${out}' } }
    $v = VersioneOnline; "$($v.esito)|$($v.id)|$($v.motivo)|$($script:n)"`;
  it("trovata, nessuna solo se Cloudflare lo dice, altrimenti fallita dopo 3 tentativi", async () => {
    const righe = await ps(
      `$Nome = "werent-anteprima"\n${bloccoVersione}\n$PausaVersioneS = 0`,
      [
        leggi(0, `avviso {"versions":[{"version_id":"11111111-0000-4000-8000-000000000000","percentage":10},{"version_id":"${ID}","percentage":90}]}`.replace("avviso ", "")),
        leggi(1, "This Worker does not exist on your account. [code: 10007]"),
        leggi(1, "The Worker werent-anteprima has no deployments."),
        leggi(1, "fetch failed"),
        leggi(1, "Authentication error [code: 10000]"),
        leggi(0, "risposta senza json"),
        leggi(0, `{"versions":[]}`),
      ].join("\n"),
    );
    expect(righe).toEqual([
      `trovata|${ID}||1`,
      "nessuna|||1",
      "nessuna|||1",
      "fallita||comando non riuscito (codice 1), 3 tentativi|3",
      "fallita||comando non riuscito (codice 1), 3 tentativi|3",
      "fallita||risposta illeggibile, 3 tentativi|3",
      "fallita||risposta senza una versione, 3 tentativi|3",
    ]);
  }, 60_000);
  it("lettura fallita: ci si ferma prima di pubblicare", () => {
    const ferma = testo.indexOf('if ($letta.esito -eq "fallita") { Esci 1');
    expect(ferma).toBeGreaterThan(0);
    expect(ferma).toBeLessThan(testo.indexOf('Passo "deploy dell\'anteprima"'));
  });
});

describe.skipIf(!suWindows)("controllo dell'anteprima dopo il deploy", () => {
  it("chiusa: 302 all'accesso del gestionale o 403 anteprima-riservata; QUALUNQUE 2xx è APERTA", async () => {
    const righe = await ps(
      `$Sito = "http://127.0.0.1:${porta}"`,
      `foreach ($p in "/gest", "/rif", "/ok200", "/ok204", "/ok206", "/err", "/altrove") { "$p => $(StatoPercorso $p)" }`,
    );
    expect(righe).toEqual([
      "/gest => chiusa-gestionale",
      "/rif => chiusa-worker",
      "/ok200 => APERTA (risposta 200)",
      "/ok204 => APERTA (risposta 204)",
      "/ok206 => APERTA (risposta 206)",
      "/err => non verificata (risposta 500)",
      "/altrove => non verificata (risposta 301 verso https://www.example.test/)",
    ]);
  }, 60_000);

  it("un percorso 2xx rende APERTA tutta l'anteprima; un 500 la lascia non verificata", async () => {
    const righe = await ps(
      `$Sito = "http://127.0.0.1:${porta}"`,
      `$PercorsiControllo = @("/gest", "/ok204", "/err"); StatoAnteprima
       $PercorsiControllo = @("/gest", "/err", "/rif"); StatoAnteprima
       $PercorsiControllo = @("/gest", "/rif"); StatoAnteprima`,
    );
    expect(righe).toEqual([
      "APERTA (risposta 204) su /ok204",
      "non verificata (risposta 500) su /err",
      "chiusa-gestionale",
    ]);
  }, 60_000);

  it("nome che non si risolve: DNS esterno e IP forzato; il motivo c'è sempre", async () => {
    const nome = `http://anteprima.prova.invalid:${porta}`;
    const [conIp] = await ps(`$Sito = "${nome}"; $RisolviIp = { param($n) "127.0.0.1" }`, `StatoPercorso "/gest"`);
    expect(conIp).toMatch(/^chiusa-gestionale \[con IP 127\.0\.0\.1 dal DNS 1\.1\.1\.1; senza: NameResolutionFailure/);
    const [aperta] = await ps(`$Sito = "${nome}"; $RisolviIp = { param($n) "127.0.0.1" }`, `StatoPercorso "/ok204"`);
    expect(aperta).toMatch(/^APERTA \(risposta 204\) \[con IP 127\.0\.0\.1/);
    const [senzaDns] = await ps(`$Sito = "${nome}"; $RisolviIp = { param($n) throw "DNS muto" }`, `StatoPercorso "/gest"`);
    expect(senzaDns).toMatch(/^non verificata \(non risponde: NameResolutionFailure: .+; DNS 1\.1\.1\.1: DNS muto\)$/);
    const [vuoto] = await ps(`$Sito = "${nome}"; $RisolviIp = { param($n) $null }`, `StatoPercorso "/gest"`);
    expect(vuoto).toMatch(/DNS 1\.1\.1\.1: nessun indirizzo per anteprima\.prova\.invalid\)$/);
    // IP che non risponde (porta chiusa): il motivo di curl.exe.
    const [ipMuto] = await ps(`$Sito = "http://anteprima.prova.invalid:1"; $RisolviIp = { param($n) "127.0.0.1" }`, `StatoPercorso "/"`);
    expect(ipMuto).toMatch(/^non verificata \(non risponde: .+; con IP 127\.0\.0\.1 dal DNS 1\.1\.1\.1: curl\.exe con IP 127\.0\.0\.1, codice [1-9]\d*: .+\)$/);
  }, 60_000);

  it("si riprova fino al tempo massimo: chiusa al secondo giro, oppure non verificata con il numero dei tentativi", async () => {
    contaAlterna = 0;
    const righe = await ps(
      `$Sito = "http://127.0.0.1:${porta}"; $AttesaMassimaS = 3; $PausaS = 1`,
      `$PercorsiControllo = @("/alterna"); "A: $(AttendiStatoAnteprima)"
       $PercorsiControllo = @("/err"); "B: $(AttendiStatoAnteprima)"
       $PercorsiControllo = @("/ok200"); "C: $(AttendiStatoAnteprima)"`,
    );
    expect(righe.find((r) => r.startsWith("A: "))).toBe("A: chiusa-gestionale");
    expect(contaAlterna).toBe(2);
    expect(righe.find((r) => r.startsWith("B: "))).toMatch(/^B: non verificata \(risposta 500\) su \/err, ancora dopo [2-9]\d* tentativi in circa 0 minuti$/);
    expect(righe.find((r) => r.startsWith("C: "))).toBe("C: APERTA (risposta 200) su /ok200");
  }, 60_000);

  it("lo script intero si legge senza errori di sintassi", async () => {
    const righe = await ps(
      "",
      `$e = $null; $t = $null; [void][System.Management.Automation.Language.Parser]::ParseFile("${SCRIPT.replace(/\\/g, "/")}", [ref]$t, [ref]$e); "errori: $($e.Count)"`,
    );
    expect(righe).toContain("errori: 0");
  }, 60_000);

  it("lo script: attesa di circa 10 minuti, esito 5 per «non verificata», elenco degli esiti in testa", () => {
    expect(blocco).toMatch(/\$AttesaMassimaS = 600/);
    expect(testo).toMatch(/\$stato = AttendiStatoAnteprima/);
    expect(testo).toMatch(/if \(\$stato -notlike "APERTA\*"\) \{ Esci 5 /);
    const testa = testo.slice(0, testo.indexOf("param("));
    for (const n of ["0 pubblicata", "1 fermo", "2 deploy", "3 anteprima APERTA", "4 anteprima APERTA", "5 pubblicata ma NON VERIFICATA"])
      expect(testa).toContain(n);
  });
});
