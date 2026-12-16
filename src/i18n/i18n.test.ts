import { describe, expect, it } from "vitest";

import { catena, testiPer } from "./dizionari.server";
import { indirizzoInLingua, linguaDaPercorso, percorsoInLingua, percorsoSenzaLingua } from "./lingue";
import { chiaveChiesta, creaTraduttore, riempi, risolviTesti } from "./risolvi";
import testiSitoIt from "./sito/it.json";
import { TESTI_NASTRO } from "@/components/sito/nastro";
import { creaSitemap, PAGINE_DI_PRIMA_RIMANDATE, PAGINE_MULTILINGUA, PAGINE_SOLO_ITALIANO } from "@/lib/sitemap";

it("nastro dell'anteprima: la riserva italiana è uguale al dizionario", () => {
  for (const [k, v] of Object.entries(TESTI_NASTRO)) expect((testiSitoIt as Record<string, string>)[k]).toBe(v);
});

describe("indirizzi e lingue", () => {
  it("italiano senza prefisso, le altre con il prefisso", () => {
    expect(percorsoInLingua("/", "it")).toBe("/");
    expect(percorsoInLingua("/", "en")).toBe("/en");
    expect(percorsoInLingua("/contatti", "ar")).toBe("/ar/contatti");
    expect(percorsoInLingua("/de/contatti", "it")).toBe("/contatti");
    expect(percorsoInLingua("/de/contatti", "zh")).toBe("/zh/contatti");
  });
  it("lingua dall'indirizzo: tutto ciò che non è un prefisso è italiano", () => {
    expect(linguaDaPercorso("/")).toBe("it");
    expect(linguaDaPercorso("/en")).toBe("en");
    expect(linguaDaPercorso("/ar/furgoni")).toBe("ar");
    expect(linguaDaPercorso("/flotta")).toBe("it");
    expect(linguaDaPercorso("/xx")).toBe("it");
    expect(percorsoSenzaLingua("/ru")).toBe("/");
    expect(percorsoSenzaLingua("/noleggio-auto")).toBe("/noleggio-auto");
  });
});

describe("risoluzione dei testi", () => {
  const it_ = {
    a: "A it",
    b: "B it",
    vuota: "x",
    "plurale.giorni.one": "{n} giorno",
    "plurale.giorni.other": "{n} giorni",
    m_x: "mx",
  };
  const en = { a: "A en", b: "B en", vuota: "y" };
  const de = { a: "A de", b: "", vuota: "" };

  it("prefissi e chiavi esatte", () => {
    expect(chiaveChiesta("m_auto", ["m_"])).toBe(true);
    expect(chiaveChiesta("menu", ["m_"])).toBe(false);
    expect(chiaveChiesta("lingue.scegli", ["lingue."])).toBe(true);
    expect(chiaveChiesta("salta", ["salta"])).toBe(true);
    expect(chiaveChiesta("saltare", ["salta"])).toBe(false);
  });

  it("riserva lingua → inglese → italiano, mai la chiave grezza; i vuoti non contano", () => {
    const r = risolviTesti([de, en, it_], ["a", "b", "vuota", "m_"]);
    expect(r).toEqual({ a: "A de", b: "B en", vuota: "y", m_x: "mx" });
    const { t } = creaTraduttore("de", r);
    expect(t("non_esiste")).toBe("");
  });

  it("solo le chiavi chieste arrivano alla pagina", () => {
    expect(Object.keys(risolviTesti([en, it_], ["a"]))).toEqual(["a"]);
  });

  it("i plurali non mescolano le forme di lingue diverse", () => {
    const ru = {
      "plurale.giorni.one": "{n} день",
      "plurale.giorni.few": "{n} дня",
      "plurale.giorni.many": "{n} дней",
      "plurale.giorni.other": "{n} дня",
    };
    const r = risolviTesti([ru, en, it_], ["plurale.giorni."]);
    const { tp } = creaTraduttore("ru", r);
    expect(tp("plurale.giorni", 1)).toBe("1 день");
    expect(tp("plurale.giorni", 3)).toBe("3 дня");
    expect(tp("plurale.giorni", 5)).toBe("5 дней");
    const zh = risolviTesti([{}, en, it_], ["plurale.giorni."]);
    expect(creaTraduttore("it", zh).tp("plurale.giorni", 1)).toBe("1 giorno");
  });

  it("segnaposto", () => {
    expect(riempi("Ciao {nome}, {altro}", { nome: "Ada" })).toBe("Ciao Ada, {altro}");
    expect(creaTraduttore("it", { x: "{n} km" }).t("x", { n: 5 })).toBe("5 km");
  });

  it("numeri dei plurali nel formato della lingua (arabo con cifre latine)", () => {
    const { tp } = creaTraduttore("ar", { "plurale.k.other": "{n}" });
    expect(tp("plurale.k", 1500)).toBe("1,500");
  });
});

describe("dizionari veri", () => {
  it("catena di riserva", () => {
    expect(catena("ar")).toEqual(["ar", "en", "it"]);
    expect(catena("it")).toEqual(["it", "en"]);
  });
  it("le chiavi della testata esistono nelle 9 lingue", async () => {
    for (const l of ["it", "en", "de", "es", "fr", "pt", "ru", "ar", "zh"] as const) {
      const r = await testiPer(l, ["menu", "sito.anteprima.nastro", "dati.sedi."]);
      expect(r["menu"]).toBeTruthy();
      expect(r["sito.anteprima.nastro"]).toBeTruthy();
      expect(r["dati.sedi.LIN.breve"]).toBeTruthy();
    }
    const ar = await testiPer("ar", ["sito.anteprima.nastro"]);
    expect(ar["sito.anteprima.nastro"]).toMatch(/معاينة/);
  });
});

describe("sitemap", () => {
  it("home in 9 lingue con hreflang, pagine di prima (ora 301) fuori", () => {
    const x = creaSitemap("https://anteprima.werentsrl.com");
    expect(x).toContain("<loc>https://anteprima.werentsrl.com/</loc>");
    expect(x).toContain("<loc>https://anteprima.werentsrl.com/ar</loc>");
    expect(x).toContain('hreflang="zh-CN" href="https://anteprima.werentsrl.com/zh"');
    expect(x).toContain('hreflang="x-default" href="https://anteprima.werentsrl.com/"');
    // (revisione del 14/12/2026) Le pagine di prima con numeri non confermati sono 301: nessuna nella sitemap.
    for (const p of PAGINE_DI_PRIMA_RIMANDATE) expect(x).not.toContain(`<loc>https://anteprima.werentsrl.com${p}</loc>`);
    expect(x).not.toContain("/noleggio-");
    expect(x).not.toContain("/flotta");
    expect(x).toContain("<loc>https://anteprima.werentsrl.com/en/sedi/olb</loc>");
    // Pagine nuove (P4) in 9 lingue più le pagine di prima solo in italiano.
    expect(x.match(/<url>/g)).toHaveLength(PAGINE_MULTILINGUA.length * 9 + PAGINE_SOLO_ITALIANO.length);
  });
});

describe("cambio lingua con i parametri (controllo di qualità del 16/12/2026, n. 1)", () => {
  it("tiene parametri e frammento: prenotazione in corso e link di gestione non si perdono", () => {
    expect(indirizzoInLingua("/prenota/auto", "en", "?sede=elmas&dal=2027-01-10", "")).toBe(
      "/en/prenota/auto?sede=elmas&dal=2027-01-10",
    );
    expect(indirizzoInLingua("/en/prenotazione/esito", "it", "?h=abc&t=xyz", "#fine")).toBe(
      "/prenotazione/esito?h=abc&t=xyz#fine",
    );
    expect(indirizzoInLingua("/de", "fr", "", "")).toBe("/fr");
    expect(indirizzoInLingua("/", "en", "?", "#")).toBe("/en");
  });
});
