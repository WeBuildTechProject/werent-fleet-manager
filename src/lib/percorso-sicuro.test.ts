/** Pagine e funzioni del sito di prima chiuse, comunque sia scritto l'indirizzo (revisione del 16/12/2026). */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import server from "@/server";

import { funzioneAmmessa, paginaChiusa, percorsoSicuro } from "./percorso-sicuro";
import { PAGINE_DI_PRIMA_CHIUSE } from "./site-mode";

const SITO = "https://www.werentsrl.com";
const ENV = { SITE_URL: SITO, WERENT_API_URL: "https://gestionale.prova.test", ANTEPRIMA: "0" };
const chiedi = (p: string, init?: RequestInit) => server.fetch(new Request(SITO + p, init), ENV, {});

/** Le stesse della prova sulla compilazione (scripts/prova-pagine-chiuse.mjs). */
const VARIANTI = (p: string) => {
  const codificata = p.replace(/[a-z]/, (c) => `%${c.charCodeAt(0).toString(16)}`);
  return [
    p, `${p}/`, p.toUpperCase(), `/${p}`, `//${p}//`, `/.${p}`, `/x/..${p}`, `/x%2f..${p}`, `/%2e${p}`, codificata,
    codificata.replace("%", "%25"), codificata.replace("%", "%2525"), `/%2f${p.slice(1)}`, `/%5c${p.slice(1)}`, `/\\${p.slice(1)}`,
    `${p}%2f`, `${p}%5c`, `${p}%20`, `${p}/qualcosa`, `${p}%2fqualcosa`, `/en${p}`, `/it${p}`, `/it/${p}`,
  ];
};

describe("pagine del sito di prima", () => {
  it.each(["/auth", "/gestionale", "/area-clienti", "/area-clienti/accedi"])("%s: nessuna variante le apre", async (p) => {
    for (const v of VARIANTI(p)) {
      let r = await chiedi(v);
      // /it… passa prima dal rimando dell'italiano: si segue una volta.
      if (/^\/it/.test(v)) r = await chiedi(r.headers.get("location")!);
      expect([v, r.status, r.headers.get("location")]).toEqual([v, 301, "/"]);
      const post = await chiedi(v, { method: "POST", body: "x" });
      expect([v, /^\/it/.test(v) ? 404 : post.status]).toEqual([v, 404]);
    }
  });

  it("indirizzo che non si può decodificare, o codificato all'infinito: 400 con le intestazioni di sicurezza", async () => {
    for (const p of ["/%", "/%zz", "/auth%", "/%c0%ae", "/auth%00", `/a%${"25".repeat(8)}75th`]) {
      const r = await chiedi(p);
      expect([p, r.status]).toEqual([p, 400]);
      expect(r.headers.get("content-security-policy")).toContain("default-src 'self'");
    }
  });

  it("il rimando dell'italiano resta sempre sul sito", async () => {
    for (const p of ["/it//altro.sito", "/it///altro.sito", "/it/%2faltro.sito", "/it/%5caltro.sito", "/it/%2f%5caltro.sito"]) {
      const dove = (await chiedi(p)).headers.get("location")!;
      expect([p, dove]).toEqual([p, "/altro.sito"]);
    }
    expect((await chiedi("/it/sedi/cag?x=1")).headers.get("location")).toBe("/sedi/cag?x=1");
  });

  it("le pagine nuove con nomi simili non c'entrano", () => {
    for (const p of ["/", "/area", "/area-riservata", "/en/area", "/accedi", "/gestisci", "/aiuto/auth", "/authx"]) {
      expect(percorsoSicuro(p)).toBe(p);
      expect([p, paginaChiusa(p)]).toEqual([p, false]);
    }
  });

  it("chiuse anche nella navigazione interna, senza variabili nella compilazione", () => {
    expect(PAGINE_DI_PRIMA_CHIUSE).toBe(true);
    for (const f of ["auth.tsx", "area-clienti.accedi.tsx", "_cliente.tsx", "_authenticated/route.tsx"])
      expect(readFileSync(path.resolve("src/routes", f), "utf8"), f).toContain('if (PAGINE_DI_PRIMA_CHIUSE) throw redirect({ to: "/" });');
  });
});

describe("funzioni del server", () => {
  it("passano solo quelle del sito nuovo; quelle di prima sono tutte chiuse", () => {
    const file = (readdirSync("src", { recursive: true }) as string[])
      .map((f) => `src/${f.replace(/\\/g, "/")}`)
      .filter((f) => /\.tsx?$/.test(f) && !f.includes(".test.") && /createServerFn\(/.test(readFileSync(f, "utf8")));
    const chiuse = file.filter((f) => !funzioneAmmessa(f)).map((f) => path.posix.basename(f)).sort();
    expect(chiuse).toEqual(
      ["booking", "cargos", "customer-portal", "documents", "fleet-ops", "invoices", "loyalty", "notifications", "payments", "receipts", "revenue", "search", "staff", "verbali"].map((x) => `${x}.functions.ts`),
    );
    expect(funzioneAmmessa(undefined)).toBe(false);
  });
});
