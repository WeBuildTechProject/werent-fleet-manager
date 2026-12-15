import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

// Le funzioni del server chiamano il gestionale: qui si prova solo la logica pura, senza rete.
vi.mock("@/lib/werent-api.server", () => ({
  WerentApiError: class extends Error {},
  werentApi: vi.fn(),
}));

import { gruppoNoleggio, noleggiFatti } from "@/lib/sito/area";
import { massimoExtra } from "@/lib/sito/prenotazione";
import * as recensioni from "@/lib/sito/recensioni";
import { pulisciRecensioni, vuote } from "@/lib/sito/recensioni";
import { schemaRichiesta } from "@/lib/sito/richieste";
import { campiSbagliati } from "@/components/sito/modulo-richiesta";
import { PAGINE_CON_CODICI } from "@/lib/tracking";

const SEDE = "11111111-1111-4111-8111-111111111111";
const CAT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const comuni = { lang: "it", email: "persona@example.test", acceptPrivacy: true };

describe("richieste dal sito (P12): stesse regole del gestionale 1.0.257", () => {
  it("accetta i campi minimi di ogni tipo", () => {
    const casi = [
      { kind: "aziende", companyName: "Azienda di prova", vatNumber: "IT01234567890", sdiCode: "abc1234", branchId: SEDE, contactName: "Nome Prova", phone: "+39 000 0000", rentalsPerMonth: "1-5" },
      { kind: "partner", contactName: "Nome Prova", activity: "Hotel di prova", phone: "000 00000", message: "Ciao" },
      { kind: "mensile", branchId: SEDE, startDate: "2027-03-01", durationMonths: 3, categoryId: CAT, contactName: "Nome Prova", phone: "000 00000" },
      { kind: "lavoro", contactName: "Nome Prova", phone: "000 00000", message: "Candidatura" },
      { kind: "contatti", contactName: "Nome Prova", message: "Domanda", phone: "", branchId: "" },
    ];
    for (const c of casi) expect(schemaRichiesta.safeParse({ ...comuni, ...c }).success, c.kind).toBe(true);
  });
  it("aziende: serve SDI oppure PEC; SDI in maiuscolo", () => {
    const base = { ...comuni, kind: "aziende", companyName: "A", vatNumber: "01234567890", branchId: SEDE, contactName: "N", phone: "00000", rentalsPerMonth: "1-5" };
    expect(schemaRichiesta.safeParse(base).success).toBe(false);
    expect(schemaRichiesta.safeParse({ ...base, pec: "pec@example.test" }).success).toBe(true);
    const r = schemaRichiesta.safeParse({ ...base, sdiCode: "abc1234" });
    expect(r.success && r.data.kind === "aziende" && r.data.sdiCode).toBe("ABC1234");
  });
  it("rifiuta privacy mancante, email sbagliata, durata fuori 1–36, tipo sconosciuto", () => {
    const m = { ...comuni, kind: "lavoro", contactName: "N", phone: "00000", message: "x" };
    expect(schemaRichiesta.safeParse({ ...m, acceptPrivacy: false }).success).toBe(false);
    expect(schemaRichiesta.safeParse({ ...m, email: "non-email" }).success).toBe(false);
    expect(schemaRichiesta.safeParse({ ...m, kind: "altro" }).success).toBe(false);
    const men = { ...comuni, kind: "mensile", branchId: SEDE, startDate: "2027-03-01", categoryId: CAT, contactName: "N", phone: "00000" };
    expect(schemaRichiesta.safeParse({ ...men, durationMonths: 0 }).success).toBe(false);
    expect(schemaRichiesta.safeParse({ ...men, durationMonths: 37 }).success).toBe(false);
  });
  it("il controllo nel browser segnala gli stessi problemi", () => {
    expect(campiSbagliati("contatti", { contactName: "", email: "x", message: "" })).toEqual(["contactName", "email", "message"]);
    expect(campiSbagliati("aziende", { companyName: "A", vatNumber: "123", contactName: "N", email: "a@b.it", phone: "00000", branchId: SEDE, rentalsPerMonth: "1-5" })).toEqual(["vatNumber", "sdiCode"]);
    expect(campiSbagliati("mensile", { branchId: SEDE, categoryId: CAT, startDate: "2027-03-01", durationMonths: "40", contactName: "N", email: "a@b.it", phone: "00000" })).toEqual(["durationMonths"]);
  });
});

describe("recensioni (P13): solo dati veri e ben formati", () => {
  it("liste vuote o risposta strana: niente da mostrare", () => {
    expect(vuote(pulisciRecensioni({ summaries: [], reviews: [] }))).toBe(true);
    expect(vuote(pulisciRecensioni(null))).toBe(true);
    expect(vuote(null)).toBe(true);
  });
  it("scarta voti fuori scala, numeri mancanti e testi vuoti", () => {
    const r = pulisciRecensioni({
      summaries: [
        { branchId: SEDE, branchCode: "CAG", branchName: "Sede di prova", rating: 4.6, reviewCount: 10, source: "Google", readOn: "2026-12-01" },
        { branchId: SEDE, branchName: "X", rating: 7, reviewCount: 10 },
        { branchId: SEDE, branchName: "X", rating: 4, reviewCount: 0 },
      ],
      reviews: [
        { id: "1", branchId: SEDE, authorName: "Persona P.", stars: 5, date: "2026-11-20", lang: "it", text: "Testo di prova", source: "Google" },
        { id: "2", branchId: SEDE, authorName: "X", stars: 6, date: "2026-11-20", text: "x", source: "Google" },
        { id: "3", branchId: SEDE, authorName: "X", stars: 4, date: "2026-11-20", text: "  ", source: "Google" },
      ],
    });
    expect(r.summaries).toHaveLength(1);
    expect(r.reviews.map((x) => x.id)).toEqual(["1"]);
  });
  it("nessun dato strutturato delle recensioni (AggregateRating, Review): Google lo esclude se lo pubblica l'azienda", () => {
    expect("aggregateRating" in recensioni).toBe(false);
    const radice = path.resolve(import.meta.dirname, "../..");
    const file = [
      "lib/sito/recensioni.ts",
      "routes/{-$lang}/sedi/$sede.tsx",
      "routes/{-$lang}/index.tsx",
      "components/sito/recensioni.tsx",
    ];
    for (const f of file) {
      const testo = readFileSync(path.join(radice, f), "utf8");
      expect(testo, f).not.toMatch(/"@type":\s*"(AggregateRating|Review)"|aggregateRating:|itemType=|schema\.org\/(Review|AggregateRating)/);
    }
  });
});

describe("extra (1.0.257): quantità massima dal gestionale", () => {
  it("maxQuantity tra 1 e 5; senza, 5", () => {
    expect(massimoExtra({ maxQuantity: 1 })).toBe(1);
    expect(massimoExtra({ maxQuantity: 3 })).toBe(3);
    expect(massimoExtra({ maxQuantity: 9 })).toBe(5);
    expect(massimoExtra({ maxQuantity: 0 })).toBe(1);
    expect(massimoExtra({})).toBe(5);
  });
});

describe("area cliente (P8)", () => {
  it("i noleggi si dividono per stato del gestionale", () => {
    expect(gruppoNoleggio("confermata")).toBe("prossimi");
    expect(gruppoNoleggio("aperta")).toBe("prossimi");
    expect(gruppoNoleggio("in_corso")).toBe("prossimi");
    expect(gruppoNoleggio("rientrata")).toBe("passati");
    expect(gruppoNoleggio("chiusa")).toBe("passati");
    expect(gruppoNoleggio("annullata")).toBe("annullati");
    expect(gruppoNoleggio("no_show")).toBe("annullati");
  });
  it("numero «Noleggi»: solo quelli iniziati, senza annullati e futuri", () => {
    const r = ["aperta", "confermata", "in_corso", "rientrata", "chiusa", "annullata", "no_show"].map((status) => ({ status }));
    expect(noleggiFatti(r)).toBe(3);
    expect(noleggiFatti([])).toBe(0);
  });
});

describe("misurazione: indirizzi con codici personali senza parametri, in ogni lingua", () => {
  it("prenotazione, area riservata e check-in", () => {
    for (const p of ["/prenotazione/WR-1", "/en/prenotazione/WR-1", "/area-riservata", "/ar/area-riservata", "/checkin/WR-1", "/zh/checkin/WR-1", "/gestisci", "/de/gestisci", "/aiuto", "/ru/aiuto/"]) expect(PAGINE_CON_CODICI.test(p), p).toBe(true);
    for (const p of ["/", "/prenota/auto", "/area", "/en/aziende", "/aiuto/cauzione"]) expect(PAGINE_CON_CODICI.test(p), p).toBe(false);
  });
});
