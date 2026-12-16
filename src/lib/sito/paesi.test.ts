import { describe, expect, it, vi } from "vitest";

import { paesi } from "./paesi";

describe("elenco dei paesi del check-in (controllo di qualità del 16/12/2026, n. 27)", () => {
  it("nomi nella lingua della pagina, sigla di due lettere come valore, senza doppioni né gruppi", () => {
    const it_ = paesi("it-IT");
    expect(it_.find((p) => p.codice === "IT")?.nome).toBe("Italia");
    expect(paesi("de-DE").find((p) => p.codice === "IT")?.nome).toBe("Italien");
    expect(it_.every((p) => /^[A-Z]{2}$/.test(p.codice))).toBe(true);
    const codici = it_.map((p) => p.codice);
    for (const x of ["EU", "UN", "UK", "SU", "YU", "ZZ"]) expect(codici).not.toContain(x);
    expect(codici).toContain("GB");
    expect(new Set(it_.map((p) => p.nome)).size).toBe(it_.length);
    expect(it_.length).toBeGreaterThan(200);
  });
});

describe("browser senza Intl.DisplayNames (revisione del 16/12/2026, M1)", () => {
  it("elenco vuoto, e il check-in torna al campo di 2 lettere con il suo aiuto", async () => {
    // Si simula Safari prima della 14.1.
    vi.stubGlobal("Intl", { ...Intl, DisplayNames: undefined });
    try {
      expect(paesi("xx-PROVA")).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
    const fs = await import("node:fs");
    const path = await import("node:path");
    const k = fs.readFileSync(path.resolve(import.meta.dirname, "../../routes/{-$lang}/checkin/$code.tsx"), "utf8");
    expect(k).toMatch(/const conElenco = paese && elencoPaesi\.length > 0;/);
    expect(k).toMatch(/paese && !conElenco\s*\? t\("sito\.checkin\.aiuto_paese"\)/);
    expect(k).toMatch(/maxLength=\{c === "licenseCountry" \? 2 :/);
  });
});
