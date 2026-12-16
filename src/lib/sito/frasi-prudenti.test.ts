// (decisione del responsabile del 16/12/2026, docs/da-confermare.md) Frasi che nessuno ha confermato: tolte dalle 9 lingue,
// qui si impedisce che tornino. Più lo stato di approvazione dei testi legali e la nota interna delle franchigie.
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import * as gruppi from "@/i18n/gruppi";
import { CONSENSO_MARKETING_ATTIVO, consensoDaMandare, dichiarazioneMostrata, mostraConsensoProfilo } from "./consenso-marketing";
import { chiaveErrore, franchigiaPerCliente } from "./prenotazione";
import { protezioneScelta, soloConLaSede } from "./prezzi";
import type { WConfig } from "../werent-booking.functions";
import { articolo } from "./aiuto";
import { APPROVATI_IL, daApprovare, type Approvazioni, type TestoDelSito } from "./approvazioni";

const SRC = path.resolve(import.meta.dirname, "../..");
const leggi = (f: string) => readFileSync(path.join(SRC, f), "utf8");
const LINGUE = ["it", "en", "de", "es", "fr", "pt", "ru", "ar", "zh"];
const CHIAVI = Object.values(gruppi).flatMap((g) => (Array.isArray(g) ? (g as unknown[]).filter((x): x is string => typeof x === "string") : []));

/** Testi che arrivano nelle pagine: i gruppi di gruppi.ts. I testi legali si cambiano solo con l'approvazione. */
function testi(l: string): [string, string][] {
  const d = { ...JSON.parse(leggi(`i18n/${l}.json`)), ...JSON.parse(leggi(`i18n/sito/${l}.json`)) } as Record<string, unknown>;
  return Object.entries(d)
    .filter(([k]) => !/^(sito\.legale\.|sito\.cookie\.|termini|privacy\.)/.test(k))
    .filter(([k]) => k.startsWith("sito.") || CHIAVI.some((c) => c === k || (c.endsWith(".") && k.startsWith(c))))
    .map(([k, v]) => [k, Array.isArray(v) ? v.join(" ") : String(v)]);
}

const VIETATE: Record<string, RegExp> = {
  it: /(riconsegna|ritiro|sedi|furgoni) in aeroporto|^in aeroporto$|(a|per) ogni noleggio( ricevi|\.$)|fattura elettronica (a|per) ogni|sempre moderna|si guidano con la patente b|controllat[aeio] (e preparat[aeio] )?prima di ogni/i,
  en: /(return|pick-up|rental) at the airport|^at the airport$|airport (pick-up|branches)|(issued|name) for every rental|invoice for every|modern fleet|checked (and prepared )?before/i,
  de: /(rückgabe|abholung|stationen) am flughafen|^am flughafen$|flughafenstation|zu jeder anmietung|rechnung (zu jeder|für jede)|moderne flotte|vor jeder übergabe geprüft/i,
  es: /(devolución|recogida|sedes) en (el )?aeropuerto|^en el aeropuerto$|en cada alquiler|oficinas del aeropuerto|siempre moderna|revisado/i,
  fr: /(restitution|prise en charge|agences) (à l'|en )aéroport|^à l'aéroport$|(pour|à) chaque location|toujours récente|contrôlé et préparé/i,
  pt: /(devolução|levantamento|sedes) (no|em) aeroporto|^no aeroporto$|emitida em cada aluguer|em cada aluguer, recebe|fatura eletrónica em cada|agências no aeroporto|sempre moderna|verificado e preparado/i,
  ru: /(возврат\S*|получение|офисы) в аэропорт|^в аэропорту$|за каждую аренду|офисах в аэропорту|проверяется и готовится|современный автопарк/i,
  ar: /(الإرجاع|التسليم|الاستلام|فروع) في المطار|^في المطار$|فاتورة إلكترونية (لكل|مع كل)|مع كل استئجار|فروعنا بالمطار|تُفحص وتُجهَّز|حديث دائمًا/,
  zh: /在机场取|^机场取|机场门店|每次租(车|赁)(均开具|[^。]*电子发票)|机场取车和还车|经过检查和整备|常换常新/,
};

describe("frasi non confermate", () => {
  it.each(LINGUE)("%s: nessuna frase tolta è tornata", (l) => {
    const t = testi(l);
    expect(t.length).toBeGreaterThan(300);
    expect(t.filter(([, v]) => VIETATE[l]!.test(v)).map(([k, v]) => `${k}: ${v}`)).toEqual([]);
  });

  it("llms.txt: vicino all'aeroporto", () => {
    const x = readFileSync(path.join(SRC, "../public/llms.txt"), "utf8");
    expect(x).toContain("vicino all'aeroporto");
    expect(x).not.toMatch(VIETATE["it"]!);
  });

  it("carte di debito: dette con chiarezza per pagamento e cauzione, nelle 9 lingue", () => {
    const debito = /debito|debit|débit|дебетов|خصم|借记卡/i;
    for (const l of LINGUE) {
      const d = JSON.parse(leggi(`i18n/sito/${l}.json`)) as Record<string, string>;
      for (const k of ["carte.0", "carte.3", "cauzione.0"]) expect(d[`sito.aiuto_art.${k}`], `${l} ${k}`).toMatch(debito);
      expect(d["sito.aiuto_art.carte.1"], l).toBeUndefined();
    }
  });

  it("franchigia: mai la nota interna; dalla 1.0.271 il testo per il cliente, se c'è", () => {
    const cat = { categoryId: "c", dailyPriceCents: 0, depositCents: null };
    const interna = "2.000 € (fascia 2: 3.500 €)";
    expect(franchigiaPerCliente({ deductibleNote: interna, byCategory: [cat] })).toBeNull();
    expect(franchigiaPerCliente({ deductibleNote: interna })).toBeNull();
    expect(franchigiaPerCliente({ deductibleNote: " Fino a 500 euro ", byCategory: [{ ...cat, damageVehicleValue: false }] })).toBe("Fino a 500 euro");
    for (const vuoto of [null, " "]) expect(franchigiaPerCliente({ deductibleNote: vuoto, byCategory: [{ ...cat, damageVehicleValue: true }] })).toBeNull();
    // Rifiuti della 1.0.271: hanno il loro testo, non «qualcosa non ha funzionato».
    for (const c of ["invalid_insurance", "protection_required"]) expect(chiaveErrore(c)).toBe(`sito.errori.${c}`);
    for (const f of ["routes/{-$lang}/prenota.$passo.tsx", "components/booking/prenota-werent-page.tsx"]) expect(leggi(f), f).not.toContain("deductibleNote");
  });
});

describe("protezione obbligatoria (gestionale 1.0.271)", () => {
  const p = (id: string, recommended = false) => ({ id, recommended });
  const cfg = (protections: unknown[], protectionRequired?: boolean) =>
    ({ protections, rules: protectionRequired === undefined ? {} : { protectionRequired } }) as unknown as WConfig;
  const scelta = (c: WConfig, prot?: string) => protezioneScelta(c, (prot ? { prot } : {}) as Parameters<typeof protezioneScelta>[1])?.id ?? null;

  it("campo assente o false: come prima, parte dalla consigliata e senza protezioni si prenota lo stesso", () => {
    for (const c of [undefined, false]) {
      expect(scelta(cfg([p("a"), p("b", true)], c))).toBe("b");
      expect([scelta(cfg([], c)), soloConLaSede(cfg([], c))]).toEqual([null, false]);
    }
  });

  it("true con protezioni: vale solo la scelta del cliente, e una protezione tolta non vale più", () => {
    const c = cfg([p("a"), p("b", true)], true);
    expect([scelta(c), scelta(c, "a"), scelta(c, "tolta"), soloConLaSede(c)]).toEqual([null, "a", null, false]);
  });

  it("true senza protezioni: si dice subito di chiamare, con un testo in tutte le lingue", () => {
    expect(soloConLaSede(cfg([], true))).toBe(true);
    for (const l of LINGUE) {
      const d = JSON.parse(leggi(`i18n/sito/${l}.json`)) as Record<string, string>;
      for (const k of ["solo_sede_t", "solo_sede_p", "scegli_protezione"]) expect(d[`sito.prenota.${k}`], `${l} ${k}`).toBeTruthy();
    }
  });
});

describe("consenso alle offerte e mancato ritiro (16/12/2026)", () => {
  it("interruttore spento: nessun «sì» parte, la casella resta solo a chi deve poterlo togliere", () => {
    expect(CONSENSO_MARKETING_ATTIVO).toBe(false);
    expect([consensoDaMandare(true), consensoDaMandare(true, true), consensoDaMandare(false, true)]).toEqual([false, true, false]);
    expect([mostraConsensoProfilo(false), mostraConsensoProfilo(true), mostraConsensoProfilo(false, true)]).toEqual([false, true, true]);
  });

  it("check-in: via solo le dichiarazioni facoltative sulle offerte, mai le obbligatorie", () => {
    const d = (key: string, title: string, required: boolean) => ({ key, title, required });
    expect(dichiarazioneMostrata(d("marketing", "Offerte e novità", false))).toBe(false);
    expect(dichiarazioneMostrata(d("marketing", "Offerte e novità", false), true)).toBe(true);
    expect(dichiarazioneMostrata(d("check_out", "Accettazione dell'offerta e del check-out", true))).toBe(true);
  });

  it("ogni pagina con la casella passa dall'interruttore", () => {
    const con: Record<string, string> = {
      "routes/{-$lang}/prenota.$passo.tsx": "{CONSENSO_MARKETING_ATTIVO ? (",
      "routes/{-$lang}/registrati.tsx": "{CONSENSO_MARKETING_ATTIVO ? (",
      "components/booking/prenota-werent-page.tsx": "{CONSENSO_MARKETING_ATTIVO ? (",
      "routes/{-$lang}/area/profilo.tsx": "{mostraConsensoProfilo(",
      "lib/werent-booking.functions.ts": "consensoDaMandare(v)",
      "lib/sito/area.ts": "consensoDaMandare(v)",
    };
    for (const [file, segno] of Object.entries(con)) expect(leggi(file), file).toContain(segno);
  });

  it("mancato ritiro: la sede valuta il caso, in tutte le lingue, e la penale si dice solo per chi cancella", () => {
    const assente = /non ti presenti|turn up|nicht zur abholung erscheinen|no te presentas|ne vous présentez pas|não comparecer|не приходите|لم تحضر|未按时取车/i;
    for (const l of LINGUE) {
      const d = JSON.parse(leggi(`i18n/sito/${l}.json`)) as Record<string, string>;
      expect(d["sito.aiuto_art.cancellazione.4"], l).toBeTruthy();
      for (const k of ["1", "1_senza", "4"]) expect(d[`sito.aiuto_art.cancellazione.${k}`], `${l} ${k}`).not.toMatch(assente);
    }
  });
});

describe("file delle lingue", () => {
  it("nessuna chiave scritta due volte (JSON tiene solo l'ultima e una frase sparisce senza errori)", () => {
    for (const l of LINGUE)
      for (const f of [`i18n/${l}.json`, `i18n/sito/${l}.json`]) {
        const chiavi = [...leggi(f).matchAll(/^\s*("(?:[^"\\]|\\.)*")\s*:/gm)].map((m) => m[1]!);
        expect(chiavi.length, f).toBe(Object.keys(JSON.parse(leggi(f))).length + chiavi.length - new Set(chiavi).size);
        expect(chiavi.filter((c, i) => chiavi.indexOf(c) !== i), f).toEqual([]);
      }
  });

  it("cancellazione: come si cancella (.3) e mancato ritiro (.4), tutt'e due nell'articolo", () => {
    const it_ = JSON.parse(leggi("i18n/sito/it.json")) as Record<string, string>;
    expect(it_["sito.aiuto_art.cancellazione.3"]).toMatch(/^Per cancellare apri la prenotazione/);
    expect(it_["sito.aiuto_art.cancellazione.4"]).toMatch(/la sede valuta il caso/);
    const voci = articolo("cancellazione")!.testo.map((v) => [v].flat().map((x) => x.k).join("/"));
    expect(voci).toEqual(["0/0_senza", "1/1_senza", "2", "3", "4"]);
  });
});

describe("regole decise per i testi legali (16/12/2026)", () => {
  const tutti = (l: string) => JSON.parse(leggi(`i18n/sito/${l}.json`)) as Record<string, string>;
  it("in 9 lingue: prepagate no, penale di un giorno, mancato ritiro alla sede, età, svincolo, Milano Linate", () => {
    const prepagate = /prepagat|prepaid|prepago|prépayée|pré-pago|предоплаченн|مسبقة الدفع|المدفوعة مسبق|预付卡/i;
    const assente = /non ti presenti|turn up|nicht erscheinen|no te presentas|ne vous présentez pas|não comparecer|неявке|لم تحضر|未按时取车/i;
    for (const l of LINGUE) {
      const d = tutti(l);
      const s = (k: string) => d[`sito.legale.termini.${k}`]!;
      for (const x of [s("s5"), d["sito.aiuto_art.carte.3"]!]) expect(x, l).toMatch(prepagate);
      for (const k of ["s3", "s3_senza"]) expect(s(k), `${l} ${k}`).not.toMatch(assente);
      expect(s("s3"), l).toContain("{penale}");
      for (const k of ["s4", "s4_senza"]) expect(s(k), `${l} ${k}`).toMatch(/21.*80/);
      expect(s("s0"), l).toContain("Milano Linate");
    }
  });

  it("nessun testo con l'indirizzo vecchio, e mai «validato» da un legale o da un consulente", () => {
    for (const l of LINGUE) expect(leggi(`i18n/${l}.json`) + leggi(`i18n/sito/${l}.json`), l).not.toMatch(/Archimede/);
    expect(leggi("i18n/sito/it.json")).not.toMatch(/(validat|approvat)[oaie] (dal|da un) (legale|consulente|avvocato)/i);
  });
});

describe("testi legali: bozza finché non sono approvati", () => {
  const nessuno = Object.fromEntries(Object.keys(APPROVATI_IL).map((k) => [k, null])) as Record<TestoDelSito, null>;
  const a = (tutti: string | null, per: Partial<Approvazioni["per"]> = {}): Approvazioni => ({ tutti, per: { ...nessuno, ...per } });

  it("una riga sola li approva tutti; una riga per testo approva solo quello", () => {
    expect(daApprovare(["cookie", "misurazione"], undefined, a(null))).toEqual(["cookie", "misurazione"]);
    expect(daApprovare(["cookie", "misurazione"], undefined, a("2026-12-16"))).toEqual([]);
    expect(daApprovare(["cookie", "misurazione"], undefined, a(null, { cookie: "2026-12-16" }))).toEqual(["misurazione"]);
    expect(daApprovare(["cookie"], undefined, a("sì"))).toEqual(["cookie"]);
  });

  it("testi approvati il 16/12/2026; può mancare solo l'accessibilità, finché il responsabile non decide", () => {
    const mancano = daApprovare(Object.keys(APPROVATI_IL) as TestoDelSito[]);
    expect(mancano.filter((x) => x !== "accessibilita")).toEqual([]);
  });

  it("testo del gestionale: solo «approvato» vale, e l'approvazione dei testi del sito non lo approva", () => {
    expect(daApprovare([], "approvato", a(null))).toEqual([]);
    expect(daApprovare([], "in_revisione", a("2026-12-16"))).toEqual(["gestionale"]);
    expect(daApprovare([], "", a(null))).toEqual(["gestionale"]);
  });
});
