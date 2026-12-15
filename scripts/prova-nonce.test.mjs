// I controlli di scripts/prova-nonce.mjs vedono davvero uno script senza nonce: la prova sulla compilazione vera la
// lancia lo script di pubblicazione dell'anteprima (scripts/prova-ingresso-anteprima.mjs).
import { execFileSync } from "node:child_process";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { controllaNonce, problemiNonce } from "./prova-nonce.mjs";

const csp = (n) => `script-src 'self' 'nonce-${n}' 'strict-dynamic'`;

describe("prova del nonce", () => {
  it("pagina a posto: script con il nonce, i dati strutturati non contano", () => {
    const html = `<script nonce="abc">1</script><script type="module" nonce='abc' src="/a.js"></script><script type="application/ld+json">{"a":">"}</script>`;
    expect(problemiNonce(html, csp("abc"))).toEqual({ nonce: "abc", script: 2, problemi: [] });
  });
  it("vede nonce mancante, sbagliato, CSP senza nonce e pagina senza script", () => {
    expect(problemiNonce(`<script>1</script>`, csp("abc")).problemi).toHaveLength(1);
    expect(problemiNonce(`<script data-nonce="abc" src=x>1</script>`, csp("abc")).problemi).toHaveLength(1);
    expect(problemiNonce(`<script async nonce="altro">1</script>`, csp("abc")).problemi).toHaveLength(1);
    expect(problemiNonce(`<script>1</script>`, "default-src 'self'").problemi).toEqual(["la CSP non ha il nonce"]);
    expect(problemiNonce(`<p>accesso</p>`, csp("abc")).problemi).toHaveLength(1);
  });
  it("vede un nonce ripetuto tra due richieste", async () => {
    const fisso = async () => ({ stato: 200, csp: csp("abc"), html: `<script nonce="abc"></script>` });
    expect((await controllaNonce(fisso, ["/"])).map((e) => e.ok)).toEqual([true, false]);
    let n = 0;
    const vario = async () => ({ stato: 200, csp: csp(`n${++n}`), html: `<script nonce="n${n}"></script>` });
    expect((await controllaNonce(vario, ["/", "/en"])).every((e) => e.ok)).toBe(true);
  });
  it("il testo per la console del browser è codice valido", () => {
    const testo = execFileSync(process.execPath, [path.resolve(import.meta.dirname, "prova-nonce.mjs"), "--console"], { encoding: "utf8" });
    expect(() => new Function(testo)).not.toThrow();
  });
});
