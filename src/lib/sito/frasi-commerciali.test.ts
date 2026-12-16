// (revisione del 14/12/2026, secondo giro) Frasi commerciali con numeri che il gestionale non conferma: il gestionale vale
// su tutto. Nessun testo fisso con «48 ore», «7 €», «100 €», «30 giorni», «15%», «24 ore» o «24/7»; i numeri veri
// arrivano dal gestionale nei segnaposto ({ore}, {euro}…).
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "../..");
const leggi = (f: string) => readFileSync(path.join(SRC, f), "utf8");
const NUMERI = /48\s?(ore|h)\b|\b7\s?€|€\s?7\b|100\s?€|€\s?100\b|30 giorni|15\s?%|24\/7|24 ore/i;
const LINGUE = ["it", "en", "de", "es", "fr", "pt", "ru", "ar", "zh"];
const PLURALE = /^plurale\..+\.(zero|one|two|few|many|other)$/;

describe("frasi commerciali con numeri non confermati dal gestionale", () => {
  it("testi italiani (demo e sito): nessuna frase con quei numeri", () => {
    for (const f of ["i18n/it.json", "i18n/sito/it.json"]) {
      const d = JSON.parse(leggi(f)) as Record<string, unknown>;
      const trovate = Object.entries(d)
        // Le durate dei cookie (es. sessione dell'area cliente, 30 giorni) e i tempi di conservazione della privacy (codici
        // di accesso, 24 ore) non sono frasi commerciali.
        .filter(([k]) => !k.startsWith("sito.cookie.d_") && k !== "privacy.05.01.00")
        .filter(([, v]) => NUMERI.test(Array.isArray(v) ? v.join(" ") : String(v)))
        .map(([k]) => k);
      expect(trovate, f).toEqual([]);
    }
  });

  it("età minima e posti del minibus: numeri del gestionale, mai nei testi fissi della domanda e della scheda", () => {
    for (const c of LINGUE) {
      const d = JSON.parse(leggi(`i18n/${c}.json`)) as Record<string, string>;
      for (const k of ["q5", "paginaAziende.minibus_9_posti"]) expect(d[k], `${c} ${k}`).toMatch(/^[^0-9]+$/);
    }
  });

  it("le altre lingue non hanno chiavi che l'italiano non ha (le frasi tolte sono tolte ovunque)", () => {
    const it_ = JSON.parse(leggi("i18n/it.json")) as Record<string, unknown>;
    for (const c of LINGUE.slice(1)) {
      const d = JSON.parse(leggi(`i18n/${c}.json`)) as Record<string, unknown>;
      expect(Object.keys(d).filter((k) => !(k in it_) && !PLURALE.test(k)), c).toEqual([]);
    }
  });

  it("piè di pagina e dati dell'azienda senza «assistenza 24/7»; striscia di fiducia tolta", () => {
    for (const f of ["components/site-footer.tsx", "lib/company.ts", "lib/fleet.ts"]) {
      const righe = leggi(f)
        .split(/\r?\n/)
        .filter((r) => !/^\s*(\/\/|\/?\*|\{\/\*)/.test(r)); // i commenti che spiegano la scelta non contano
      expect(righe.filter((r) => NUMERI.test(r)), f).toEqual([]);
    }
    expect(existsSync(path.join(SRC, "components/trust-strip.tsx"))).toBe(false);
  });
});
