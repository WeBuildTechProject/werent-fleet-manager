/**
 * Prove dell'ingresso del sito (src/server.ts), revisione del 14/12/2026: file statici dell'anteprima solo dopo il
 * cancello, pagina d'errore 500 con gli header di sicurezza. Dati inventati, gestionale finto, nessuna chiamata vera.
 * La prova sulla compilazione vera (nitro compreso) è scripts/prova-ingresso-anteprima.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { COLLEGAMENTO_FILE_ANTEPRIMA, svuotaMemoriaAnteprima } from "./lib/anteprima";
import { renderErrorPage } from "./lib/error-page";
import server from "./server";

const API = "https://gestionale.prova.test";
const ENV = { ANTEPRIMA: "1", WERENT_API_URL: API, WERENT_API_KEY: "chiave-sito-finta" };
const ctx = {};

function b64url(dati: Uint8Array | string): string {
  const byte = typeof dati === "string" ? new TextEncoder().encode(dati) : dati;
  let bin = "";
  for (const b of byte) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fileFinti() {
  const chiamate: string[] = [];
  return {
    chiamate,
    fetch: async (r: Request) => {
      const p = new URL(r.url).pathname;
      chiamate.push(p);
      return p === "/manca.txt"
        ? new Response("no", { status: 404 })
        : new Response(`file ${p}`, {
            headers: { "cache-control": "public, max-age=31536000, immutable" },
          });
    },
  };
}

const richiesta = (p: string, cookie?: string) =>
  new Request(
    `https://anteprima.werentsrl.com${p}`,
    cookie ? { headers: { cookie: `__Host-anteprima=${cookie}` } } : {},
  );

beforeEach(() => svuotaMemoriaAnteprima());
afterEach(() => vi.unstubAllGlobals());

describe("file statici dell'anteprima (punto ALTO)", () => {
  it("senza accesso: /llms.txt, /img, /assets, /font e l'icona → 302 all'accesso, file mai letti", async () => {
    const files = fileFinti();
    const env = { ...ENV, [COLLEGAMENTO_FILE_ANTEPRIMA]: files };
    for (const p of [
      "/llms.txt",
      "/img/ai/foto.avif",
      "/assets/x-1a2B.js",
      "/font/inter-latin.woff2",
      "/favicon.ico",
    ]) {
      const r = await server.fetch(richiesta(p), env, ctx);
      expect(r.status).toBe(302);
      expect(r.headers.get("location")).toBe(
        `${API}/anteprima-accesso?ritorno=${encodeURIComponent(p)}`,
      );
      expect(r.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      expect(r.headers.get("cache-control")).toBe("private, no-store");
    }
    expect(files.chiamate).toHaveLength(0);
  });

  it("senza chiave API: 403 anteprima-riservata, file mai letti", async () => {
    const files = fileFinti();
    const r = await server.fetch(
      richiesta("/llms.txt"),
      { ANTEPRIMA: "1", WERENT_API_URL: API, [COLLEGAMENTO_FILE_ANTEPRIMA]: files },
      ctx,
    );
    expect(r.status).toBe(403);
    expect(await r.text()).toContain("anteprima-riservata");
    expect(files.chiamate).toHaveLength(0);
  });

  it("con l'accesso: il file arriva dal collegamento, con noindex e senza cache condivise", async () => {
    const chiavi = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
      "sign",
      "verify",
    ])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey("jwk", chiavi.publicKey);
    const ora = Math.floor(Date.now() / 1000);
    const h = b64url(JSON.stringify({ alg: "EdDSA", typ: "JWT", kid: "k1" }));
    const c = b64url(
      JSON.stringify({
        iss: API,
        aud: "anteprima",
        sub: "u-1",
        name: "Prova",
        iat: ora,
        exp: ora + 3600,
        jti: "j",
      }),
    );
    const s = b64url(
      new Uint8Array(
        await crypto.subtle.sign(
          { name: "Ed25519" },
          chiavi.privateKey,
          new TextEncoder().encode(`${h}.${c}`),
        ),
      ),
    );
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.endsWith("/anteprima/chiave"))
        return Response.json({ keys: [{ ...jwk, kid: "k1", alg: "EdDSA", use: "sig" }] });
      if (u.includes("/anteprima/verifica")) return Response.json({ attivo: true });
      return new Response("?", { status: 404 });
    });
    const files = fileFinti();
    const env = { ...ENV, [COLLEGAMENTO_FILE_ANTEPRIMA]: files };
    const r = await server.fetch(richiesta("/assets/x-1a2B.js", `${h}.${c}.${s}`), env, ctx);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("file /assets/x-1a2B.js");
    expect(r.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(files.chiamate).toEqual(["/assets/x-1a2B.js"]);
  });

  it("sito vero: nessun collegamento dell'anteprima, il cancello non c'è (i file li serve Cloudflare prima del Worker)", async () => {
    const files = fileFinti();
    // Sul sito vero il collegamento si chiama ASSETS: src/server.ts non lo usa mai.
    const r = await server.fetch(
      new Request("https://www.werentsrl.com/robots.txt"),
      { ASSETS: files },
      ctx,
    );
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("Sitemap: https://www.werentsrl.com/sitemap.xml");
    expect(files.chiamate).toHaveLength(0);
  });
});

describe("pagina d'errore 500 (punto basso)", () => {
  it("passa da withSecurityHeaders: CSP, nosniff, noindex nell'anteprima", async () => {
    // Ambiente che si rompe alla prima lettura: l'errore finisce nel catch di src/server.ts.
    let rotto = true;
    const env = new Proxy({ ...ENV } as Record<string, unknown>, {
      has(t, k) {
        if (rotto) {
          rotto = false;
          throw new Error("ambiente rotto (prova)");
        }
        return k in t;
      },
    });
    const errore = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await server.fetch(richiesta("/"), env, ctx);
    errore.mockRestore();
    expect(r.status).toBe(500);
    expect(r.headers.get("content-type")).toContain("text/html");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(r.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(r.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("CSP con nonce (audit del 15/12/2026)", () => {
  const csp = async (p: string) => (await server.fetch(new Request(`https://www.werentsrl.com${p}`), {}, ctx)).headers.get("content-security-policy") ?? "";
  it("nonce diverso a ogni risposta, 'strict-dynamic', niente gestori negli attributi", async () => {
    const [a, b] = [await csp("/sitemap.xml"), await csp("/sitemap.xml")];
    const nonce = (x: string) => /'nonce-([A-Za-z0-9+/]{24})'/.exec(x)?.[1];
    expect(nonce(a)).toBeTruthy();
    expect(nonce(a)).not.toBe(nonce(b));
    expect(a).toContain("'strict-dynamic'");
    expect(a).toContain("script-src-attr 'none'");
  });
  it("pagina d'errore: nella lingua dell'indirizzo e senza script", () => {
    expect(renderErrorPage("ar")).toContain('dir="rtl"');
    for (const l of ["it", "en", "zh"] as const) expect(renderErrorPage(l)).not.toMatch(/<script|\son[a-z]+=/);
  });
});
