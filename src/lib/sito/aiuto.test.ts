// Prove del centro aiuto, delle pagine legali e del banner dei cookie (pacchetto P7): niente numeri commerciali scritti
// nei testi, segnaposto solo da /config, varianti «_senza» quando /config non risponde, ricerca, testi nelle 9 lingue.
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CODICI_LINGUA } from "@/i18n/lingue";
import { creaSitemap } from "@/lib/sitemap";
import type { WConfig } from "@/lib/werent-booking.functions";

import {
  ARTICOLI,
  CATEGORIE,
  POPOLARI,
  RAPIDI,
  articolo,
  cerca,
  estratto,
  frasiEta,
  frasiPrimaDiPagare,
  norm,
  paragrafi,
  sceltaParagrafo,
  tutteLeChiavi,
  valoriAiuto,
  type Variante,
  type VoceIndice,
} from "./aiuto";

const cartella = path.resolve(import.meta.dirname, "../../i18n/sito");
const diz = Object.fromEntries(
  CODICI_LINGUA.map((l) => [l, JSON.parse(fs.readFileSync(path.join(cartella, `${l}.json`), "utf8")) as Record<string, string>]),
) as Record<(typeof CODICI_LINGUA)[number], Record<string, string>>;
const it_ = diz.it;

const segnaposto = (s: string) => [...s.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]!);
const riempi = (s: string, v: Record<string, string | number>) => s.replace(/\{([a-zA-Z0-9_]+)\}/g, (x, n: string) => (n in v ? String(v[n]) : x));
const t = (l: keyof typeof diz) => (k: string, v?: Record<string, string | number>) => riempi(diz[l][k] ?? "", v ?? {});

const config = {
  branches: [],
  categories: [
    { depositCents: 80000 },
    { depositCents: 150000 },
  ],
  extras: [],
  protections: [{ byCategory: [{ depositCents: 10000 }, { depositCents: null }] }],
  oneWay: [],
  rules: {
    driverAgeMin: 19,
    driverAgeMax: 86,
    minLeadHours: 2,
    holdMinutes: 15,
    advancePct: 20,
    fullPaymentWithinDays: 7,
    cancellationNoticeHours: 48,
    cancellationMinPenaltyCents: 8000,
  },
} as unknown as WConfig;

describe("centro aiuto: struttura", () => {
  it("9 categorie e 33 articoli, come la demo; ogni categoria ha articoli", () => {
    expect(CATEGORIE).toHaveLength(9);
    expect(ARTICOLI).toHaveLength(33);
    expect(new Set(ARTICOLI.map((a) => a.id)).size).toBe(33);
    for (const c of CATEGORIE) expect(ARTICOLI.some((a) => a.cat === c.id)).toBe(true);
    for (const id of [...POPOLARI, ...RAPIDI]) expect(articolo(id)).toBeTruthy();
  });

  it("ogni testo del centro aiuto esiste in tutte le 9 lingue", () => {
    for (const l of CODICI_LINGUA) for (const k of tutteLeChiavi()) expect(diz[l][k], `${l} ${k}`).toBeTruthy();
  });

  it("ogni variante usa solo i segnaposto che chiede; le varianti «_senza» non ne usano", () => {
    for (const a of ARTICOLI)
      for (const p of a.testo)
        for (const v of (Array.isArray(p) ? p : [p]) as Variante[]) {
          const k = `sito.aiuto_art.${a.id}.${v.k}`;
          for (const l of CODICI_LINGUA) {
            const usati = segnaposto(diz[l][k]!);
            for (const u of usati) expect(v.richiede ?? [], `${l} ${k} {${u}}`).toContain(u);
            if (v.k.endsWith("_senza")) expect(usati, `${l} ${k}`).toEqual([]);
          }
        }
  });
});

describe("centro aiuto: nessun numero commerciale nei testi (decisione del 14/12/2026)", () => {
  it("nessuna cifra nei testi degli articoli e delle categorie, in nessuna lingua", () => {
    for (const l of CODICI_LINGUA)
      for (const [k, v] of Object.entries(diz[l]))
        if (k.startsWith("sito.aiuto_art.") || k.startsWith("sito.aiuto_c.")) expect(v, `${l} ${k}`).not.toMatch(/[0-9٠-٩]/);
  });

  it("mai «[da confermare]» né il segno {dc} della demo", () => {
    for (const l of CODICI_LINGUA)
      for (const [k, v] of Object.entries(diz[l]))
        if (k.startsWith("sito.")) {
          expect(v, `${l} ${k}`).not.toContain("{dc}");
          expect(v.toLowerCase(), `${l} ${k}`).not.toContain("da confermare");
        }
  });

  it("niente regole della demo che contraddicono il gestionale", () => {
    const tutto = Object.entries(it_)
      .filter(([k]) => k.startsWith("sito.aiuto_art.") || k.startsWith("sito.legale."))
      .map(([, v]) => v)
      .join("\n");
    for (const vietato of ["48 ore", "18 anni", "100 €", "3 €", "5%", "15%", "30 giorni", "24 ore su 24", "assistenza@werentsrl.com", "Via Archimede"])
      expect(tutto).not.toContain(vietato);
  });
});

describe("centro aiuto: valori da /config", () => {
  it("valori delle regole nella lingua della pagina", () => {
    const v = valoriAiuto(config, "it-IT", "booking@example.test");
    expect(v.ore).toBe(48);
    expect(v.acconto).toBe(20);
    expect(v.giorni).toBe(7);
    expect([v.min, v.max]).toEqual([19, 86]);
    expect(v.penale).toMatch(/80,00/);
    expect(v.minimo).toMatch(/100,00/);
    expect(v.massimo).toMatch(/1\.?500,00/);
    expect(v.email).toBe("booking@example.test");
  });

  it("senza /config restano solo i dati della società e si usano le varianti «_senza»", () => {
    const v = valoriAiuto(null, "it-IT", "booking@example.test");
    expect(v).toEqual({ email: "booking@example.test" });
    for (const a of ARTICOLI) for (const p of paragrafi(a, v, t("it"))) expect(p, a.id).not.toMatch(/[0-9{}]/);
  });

  it("con /config i numeri arrivano dal gestionale, mai dal testo", () => {
    const v = valoriAiuto(config, "it-IT");
    const canc = paragrafi(articolo("cancellazione")!, v, t("it"));
    expect(canc[0]).toContain("48 ore");
    expect(canc[1]).toMatch(/80,00/);
    const pag = paragrafi(articolo("pagamento")!, v, t("it"));
    expect(pag[1]).toContain("7 giorni");
    expect(pag[1]).toContain("20%");
    // Valori diversi nel gestionale = testo diverso, senza toccare il sito.
    const altro = valoriAiuto({ ...config, rules: { ...config.rules, cancellationNoticeHours: 72 } }, "it-IT");
    expect(paragrafi(articolo("cancellazione")!, altro, t("it"))[0]).toContain("72 ore");
    // In arabo le cifre latine, come nel resto del sito.
    const ar = paragrafi(articolo("eta")!, valoriAiuto(config, "ar-u-nu-latn"), t("ar"));
    expect(ar[0]).toContain("19");
  });

  it("cauzione: intervallo, valore unico o variante senza numeri", () => {
    const a = articolo("cauzione")!;
    expect(sceltaParagrafo(a.testo[1]!, { minimo: "1", massimo: "2" }).k).toBe("1");
    expect(sceltaParagrafo(a.testo[1]!, { minimo: "1", massimo: "1" }).k).toBe("1_uno");
    expect(sceltaParagrafo(a.testo[1]!, {}).k).toBe("1_senza");
  });

  it("valori assurdi da /config si ignorano", () => {
    const v = valoriAiuto({ ...config, rules: { ...config.rules, advancePct: 150, cancellationNoticeHours: -1, driverAgeMin: 90 } } as WConfig, "it-IT");
    expect(v.acconto).toBeUndefined();
    expect(v.ore).toBeUndefined();
    expect(v.min).toBeUndefined();
  });
});

describe("centro aiuto: ricerca mentre si scrive", () => {
  const indice = (l: keyof typeof diz): VoceIndice[] => {
    const v = valoriAiuto(config, "it-IT", "booking@example.test");
    return ARTICOLI.map((a) => ({
      id: a.id,
      titolo: t(l)(`sito.aiuto_art.${a.id}.titolo`),
      corpo: paragrafi(a, v, t(l)).join(" "),
      categoria: t(l)(`sito.aiuto_c.${a.cat}`),
      parole: a.parole,
    }));
  };

  it("prima gli articoli con la parola nel titolo", () => {
    expect(cerca(indice("it"), "cauzione")[0]!.id).toBe("cauzione");
    expect(cerca(indice("it"), "  ")).toEqual([]);
  });

  it("senza maiuscole e accenti, con i sinonimi di altre lingue", () => {
    expect(cerca(indice("it"), "ETÀ").map((x) => x.id)).toContain("eta");
    expect(cerca(indice("en"), "deposit").map((x) => x.id)).toContain("cauzione");
    expect(cerca(indice("de"), "kaution").map((x) => x.id)).toContain("cauzione");
    expect(cerca(indice("fr"), "annulation").map((x) => x.id)).toContain("cancellazione");
  });

  it("arabo, russo e cinese", () => {
    expect(cerca(indice("ru"), "залог").map((x) => x.id)).toContain("cauzione");
    expect(cerca(indice("zh"), "押金").map((x) => x.id)).toContain("cauzione");
    expect(cerca(indice("ar"), "الوديعة").length).toBeGreaterThan(0);
    expect(norm("إلغاء")).toBe(norm("الغاء"));
  });

  it("nessun risultato per parole che non ci sono", () => {
    expect(cerca(indice("it"), "astronave")).toEqual([]);
  });

  it("estratto intorno alla parola cercata", () => {
    const testo = "a".repeat(200) + " cauzione " + "b".repeat(200);
    const e = estratto(testo, "cauzione");
    expect(e.startsWith("…")).toBe(true);
    expect(e).toContain("cauzione");
    expect(estratto("breve", "")).toBe("breve");
  });
});

describe("pagine legali e cookie", () => {
  it("sintesi dei termini: «_senza» senza numeri, le altre solo con i valori di /config o della società", () => {
    const ammessi = new Set(["societa", "indirizzo", "piva", "email", "giorni", "acconto", "ore", "penale", "min", "max", "oltre", "versione", "data"]);
    for (const l of CODICI_LINGUA)
      for (const [k, testo] of Object.entries(diz[l]))
        if (k.startsWith("sito.legale.")) {
          // (16/12/2026) Fasce del supplemento per età decise dal responsabile: 21 e 80, solo in questi due testi.
          const v = /termini\.s4(_senza)?$/.test(k) ? testo.replace(/21|80/g, "") : testo;
          for (const u of segnaposto(v)) expect(ammessi.has(u), `${l} ${k} {${u}}`).toBe(true);
          if (k.endsWith("_senza")) expect(v, `${l} ${k}`).not.toMatch(/[0-9{}]/);
          if (k.startsWith("sito.legale.termini.") || k.startsWith("sito.legale.privacy.")) expect(v, `${l} ${k}`).not.toMatch(/[0-9]/);
        }
  });

  it("età nei termini: 19 al ritiro, 86 sì e 87 no alla riconsegna, con i numeri di /config in 9 lingue", () => {
    const v = valoriAiuto(config, "it-IT");
    for (const l of CODICI_LINGUA) {
      const testo = t(l)("sito.legale.termini.s4", v);
      for (const n of ["19", "86", "87"]) expect(testo, `${l} ${n}`).toContain(n);
      for (const k of ["sito.aiuto_art.eta.0", "sito.errori.driver_age", "sito.prenota.nascita_aiuto"]) expect(segnaposto(diz[l][k]!), `${l} ${k}`).toEqual(["min", "max"]);
      for (const k of ["sito.legale.termini.s4", "sito.prenota.eta_riconsegna"]) expect(diz[l][k], `${l} ${k}`).toMatch(/\{max\}[^]*\{oltre\}|\{oltre\}[^]*\{max\}/);
    }
  });

  it("banner e cookie policy nelle 9 lingue, senza i cookie della demo", () => {
    for (const l of CODICI_LINGUA) {
      for (const k of ["banner_titolo", "banner_testo", "solo_necessari", "accetta", "preferenze", "r_anteprima", "r_sessione"])
        expect(diz[l][`sito.cookie.${k}`], `${l} ${k}`).toBeTruthy();
      expect(Object.values(diz[l]).join(" ")).not.toContain("wr_profili");
    }
  });

  it("niente a Google senza consenso: nessuna lingua descrive ancora il comportamento di prima (16/12/2026)", () => {
    const PRIMA: Record<string, RegExp> = {
      it: /segnali senza cookie|anche se non dai il consenso|anche senza consenso|«avanzata»/i,
      en: /cookieless|even if you do not give consent|even without consent|“advanced”/i,
      de: /Signale ohne Cookies|auch wenn Sie nicht einwilligen|auch ohne Einwilligung|«erweiterten»/i,
      es: /señales sin cookies|aunque no des tu consentimiento|incluso sin consentimiento|«avanzado»/i,
      fr: /signaux sans cookies|même si vous ne donnez pas|même sans consentement|« avancé »/i,
      pt: /sinais sem cookies|mesmo que não dê o consentimento|mesmo sem consentimento|«avançado»/i,
      ru: /сигналы без cookie|даже если вы не даёте согласия|даже без согласия|«расширенном»/i,
      ar: /إشارات دون ملفات|حتى إذا لم تعطِ موافقتك|حتى دون موافقة|«المتقدم»/,
      zh: /不含 Cookie 的信号|即使您未同意|即使未经同意|“高级”/,
    };
    for (const l of CODICI_LINGUA) {
      for (const [k, v] of Object.entries(diz[l])) if (/^sito\.(cookie|legale)\.|^privacy\./.test(k)) expect(v, `${l} ${k}`).not.toMatch(PRIMA[l]!);
      const d = diz[l];
      const base = JSON.parse(fs.readFileSync(`src/i18n/${l}.json`, "utf8")) as Record<string, string>;
      for (const k of ["annunci_t", "annunci_1"]) expect(d[`sito.legale.misura.${k}`], l).toMatch(/gclid.*gbraid.*wbraid/);
      expect(d["sito.cookie.r_sessione"], l).not.toMatch(/gclid|UTM/);
      expect(d["sito.cookie.r_provenienza"], l).toMatch(/gclid.*gbraid.*wbraid.*UTM/);
      expect(d["sito.cookie.r_conversioni"], l).toBeTruthy();
      // Fornitori, Polizia (CaRGOS) e contatto unico nella sintesi della privacy.
      for (const nome of ["Stripe", "Aruba", "Cloudflare", "Google", "CaRGOS"]) expect(base["privacy.03.01.00"], l).toContain(nome);
      expect(base["privacy.04.00"], l).toContain("GPS");
      expect(base["privacy.06.01.00"], l).toContain("{email}");
    }
    // Memorie che dipendono dal consenso: mai «tecniche» nella tabella.
    const tabella = fs.readFileSync("src/components/sito/legale.tsx", "utf8");
    for (const m of ["werent.attribution · werent.utm", "werent.conversions"]) expect(tabella).toMatch(new RegExp(`nome: "${m}", tipo: "(misurazione|marketing)"`));
  });

  it("sitemap: centro aiuto e legali in 9 lingue; privacy e cookie fuori (noindex)", () => {
    const x = creaSitemap("https://www.werentsrl.com");
    expect(x).toContain("<loc>https://www.werentsrl.com/aiuto</loc>");
    expect(x).toContain("<loc>https://www.werentsrl.com/ar/aiuto/cauzione</loc>");
    expect(x).toContain("<loc>https://www.werentsrl.com/en/aiuto/cat/pagamenti</loc>");
    expect(x).toContain("<loc>https://www.werentsrl.com/de/termini-e-condizioni</loc>");
    expect(x).toContain("<loc>https://www.werentsrl.com/condizioni-generali</loc>");
    expect(x).toContain("<loc>https://www.werentsrl.com/zh/accessibilita</loc>");
    expect(x).not.toContain("/privacy-policy");
    expect(x).not.toContain("/gestisci");
  });
});

describe("frasi prima di pagare (controllo di qualità del 16/12/2026, n. 3 e 4)", () => {
  it("annullo con i numeri del gestionale e carta per la cauzione, in tutte le lingue", () => {
    const chiavi = frasiPrimaDiPagare(valoriAiuto(config, "it-IT"), true);
    expect(chiavi).toEqual([
      "sito.aiuto_art.cancellazione.0",
      "sito.aiuto_art.cancellazione.1",
      "sito.aiuto_art.carte.3",
    ]);
    const v = { ore: 48, penale: "80,00 €" };
    const testi = chiavi.map((k) => t("it")(k, v));
    expect(testi[0]).toContain("48 ore");
    expect(testi[1]).toContain("80,00");
    expect(testi[2]).toMatch(/prepagate/);
    for (const l of CODICI_LINGUA) for (const k of chiavi) expect(diz[l][k], `${l} ${k}`).toBeTruthy();
  });
  it("senza le ore di annullo nessuna regola di annullo; senza penale la variante «_senza»; senza cauzione niente carta", () => {
    expect(frasiPrimaDiPagare({}, true)).toEqual(["sito.aiuto_art.carte.3"]);
    expect(frasiPrimaDiPagare({ ore: 48 }, false)).toEqual([
      "sito.aiuto_art.cancellazione.0",
      "sito.aiuto_art.cancellazione.1_senza",
    ]);
  });
});

describe("età e supplemento prima di scegliere l'auto (controllo di qualità del 16/12/2026, n. 5)", () => {
  it("età del gestionale e supplemento; senza età la variante «_senza»", () => {
    const chiavi = frasiEta(valoriAiuto(config, "it-IT"));
    expect(chiavi).toEqual(["sito.aiuto_art.eta.0", "sito.aiuto_art.eta.1"]);
    expect(t("it")(chiavi[0]!, { min: 19, max: 86 })).toContain("19");
    expect(t("it")(chiavi[1]!)).toMatch(/supplemento/);
    expect(frasiEta({})[0]).toBe("sito.aiuto_art.eta.0_senza");
    for (const l of CODICI_LINGUA) for (const k of [...chiavi, "sito.aiuto_art.eta.0_senza"]) expect(diz[l][k], `${l} ${k}`).toBeTruthy();
  });
});
