/** Pagine e funzioni del sito di prima chiuse, comunque sia scritto l'indirizzo (revisione del 16/12/2026). */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import server from "@/server";

import { funzioneAmmessa, paginaChiusa, percorsoSicuro, rottaDiPrima } from "./percorso-sicuro";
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

  it("rotte per altri programmi del sito di prima: 404 con ogni metodo e comunque scritte", async () => {
    for (const p of ["/api/public/cron/cargos", "/api/public/cron/notifications", "/api/public/stripe/webhook", "/lovable/email/auth/webhook", "/lovable/email/auth/preview", "/lovable/email/transactional/preview"])
      for (const v of [p, p.toUpperCase(), `/${p}`, p.replace("p", "%70"), p.replace("l", "%256c"), `${p}/`])
        for (const method of ["GET", "POST", "PUT"]) expect([v, method, (await chiedi(v, { method })).status]).toEqual([v, method, 404]);
    for (const p of ["/api/sito/area/documenti", "/api/sito/checkin/X/documenti", "/_serverFn/x"]) expect(rottaDiPrima(p)).toBe(false);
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

describe("vecchio archivio esterno", () => {
  // Dalle pagine, dal server e dall'avvio del sito nuovo si seguono tutti gli import: nessuno ci arriva, nemmeno i testi
  // legali. L'elenco dei pacchetti è chiuso: una libreria nuova va aggiunta qui apposta.
  it("nessun file del sito nuovo lo usa, nel browser o nel server", () => {
    const risolvi = (da: string, s: string) => {
      const base = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? path.posix.join(path.posix.dirname(da), s) : null;
      return base && ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((e) => base + e).find((f) => /\.tsx?$/.test(f) && existsSync(f));
    };
    const rotte = (readdirSync("src/routes", { recursive: true }) as string[])
      .map((f) => `src/routes/${f.replace(/\\/g, "/")}`)
      .filter((f) => /\.tsx?$/.test(f) && /\{-\$lang\}|routes\/api\/sito|__root/.test(f));
    const visti = new Set([...rotte, "src/server.ts", "src/start.ts", "src/router.tsx"]);
    const arrivi: string[] = [];
    const pacchetti = /^(@radix-ui\/|@tanstack\/|node:|(class-variance-authority|clsx|embla-carousel-react|lucide-react|react|sonner|tailwind-merge|zod)$)/;
    for (const f of visti)
      for (const [, s] of readFileSync(f, "utf8").matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g)) {
        if (s!.includes("routeTree")) continue;
        if (s!.includes("integrations/") || (!/^(@\/|\.)/.test(s!) && !pacchetti.test(s!))) arrivi.push(`${f} → ${s}`);
        const r = risolvi(f, s!);
        if (r) visti.add(r);
      }
    expect(arrivi).toEqual([]);
    expect(visti.size).toBeGreaterThan(100);
    expect(visti.has("src/lib/legal.tsx")).toBe(false);
  });

  it("la CSP non lo ammette più", async () => {
    const csp = (await chiedi("/auth")).headers.get("content-security-policy")!;
    expect(/connect-src ([^;]*)/.exec(csp)![1]).toMatch(/^'self' https:\/\/\*\.google-analytics\.com/);
    expect(csp).not.toContain("wss:");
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
