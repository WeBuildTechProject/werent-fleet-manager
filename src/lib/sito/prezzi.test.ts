import { beforeEach, describe, expect, it, vi } from "vitest";

// Prezzi nella pagina (15/12/2026): qui le funzioni del server con il gestionale finto; nel browser c'è scripts/prova-prezzi.mjs.
const { api, passa } = vi.hoisted(() => ({ api: vi.fn(), passa: vi.fn((_ambito: string) => true) }));
vi.mock("@tanstack/react-start", () => ({
  createServerOnlyFn: (f: unknown) => f,
  createServerFn: () => {
    const b = { inputValidator: () => b, handler: (h: unknown) => h };
    return b;
  },
}));
vi.mock("@/lib/antispam.server", () => ({ allow: passa, clientIp: () => "203.0.113.1" }));
vi.mock("@/lib/werent-api.server", async () => ({
  WerentApiError: class extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
  werentApi: api,
  romeToIso: (await import("./fuso")).romeToIso,
}));

import { hashKey } from "@tanstack/react-query";

import { svuotaConfigInMemoria } from "@/lib/werent-booking.functions";

import { aggiungiGiorni, leggiRicerca, oggiRoma } from "./prenotazione";
import { chiavePreventivo, chiaveRicerca, partenza } from "./prezzi";
import { primaSchermata } from "./prezzi.server";

const SEDE = "11111111-1111-4111-8111-111111111111";
const CAT = "22222222-2222-4222-8222-222222222222";
const PROT = "33333333-3333-4333-8333-333333333333";
const config = {
  branches: [{ id: SEDE, code: "CAG", seasonStart: null, seasonEnd: null }],
  categories: [{ id: CAT }],
  protections: [{ id: PROT, recommended: true }],
  rules: { minLeadHours: 2 },
};
const dal = aggiungiGiorni(oggiRoma(), 20);
const al = aggiungiGiorni(oggiRoma(), 23);
const ricerca = { da: "CAG", dal, oraDal: "10:00", al, oraAl: "10:00" };
const trip = { pickupBranchId: SEDE, returnBranchId: SEDE, dateFrom: dal, timeFrom: "10:00", dateTo: al, timeTo: "10:00" };
const chiamate = () => api.mock.calls.map((c) => c[1]);

beforeEach(() => {
  svuotaConfigInMemoria();
  passa.mockReset().mockReturnValue(true);
  api.mockReset().mockImplementation(async (_m: string, path: string) =>
    path.startsWith("/config") ? config : path === "/search" ? { results: [{ categoryId: CAT }] } : { available: true },
  );
});

describe("prima schermata preparata dal server", () => {
  it("le auto della ricerca, con la stessa chiave che userà il browser", async () => {
    const r = await primaSchermata("en", "auto", ricerca);
    expect(r.prezzi).toEqual({ chiave: hashKey(chiaveRicerca(trip, "en")), auto: [{ categoryId: CAT }] });
    expect(chiamate()).toEqual(["/config?lang=en", "/search"]);
    expect(passa.mock.calls.map((c) => c[0])).toEqual(["search"]);
  });
  it("il preventivo nei passi dopo, con protezione consigliata, extra e codice; mai la data di nascita", async () => {
    const extra = `${PROT}:2`;
    const r = await primaSchermata("it", "dati", { ...ricerca, cat: CAT, extra, codice: "PROVA10", driverBirthDate: "1990-01-01" });
    const chiave = chiavePreventivo({ trip, categoria: CAT, protezione: PROT, extra: [{ extraId: PROT, quantity: 2 }], nascita: null, codice: "PROVA10", lingua: "it" });
    expect(r.prezzi).toEqual({ chiave: hashKey(chiave), preventivo: { available: true } });
    expect(api.mock.calls[1]![2]).toMatchObject({ categoryId: CAT, insurancePackageId: PROT, couponCode: "PROVA10" });
    expect(JSON.stringify([api.mock.calls[1], r.prezzi])).not.toContain("1990-01-01");
  });
  it("ricerca incompleta, con date impossibili o passate: nessuna richiesta di prezzi", async () => {
    for (const x of [{}, { ...ricerca, da: "XXX" }, { ...ricerca, dal: "2027-02-31" }, { ...ricerca, dal: "2020-01-01" }, { ...ricerca, al: dal }]) {
      const r = await primaSchermata("it", "auto", x);
      expect(r.config).not.toBeNull();
      expect(r.prezzi).toBeNull();
    }
    expect(await primaSchermata("it", "extra", ricerca)).toMatchObject({ prezzi: null });
    expect(chiamate()).toEqual(["/config?lang=it"]);
  });
  it("gestionale spento, prezzi rifiutati o troppe richieste dello stesso visitatore: la pagina esce lo stesso", async () => {
    api.mockRejectedValueOnce(new Error("spento"));
    expect(await primaSchermata("it", "auto", ricerca)).toEqual({ config: null, prezzi: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
    passa.mockReturnValue(false);
    expect(await primaSchermata("it", "auto", ricerca)).toMatchObject({ prezzi: null });
    expect(chiamate()).not.toContain("/search");
    passa.mockReturnValue(true);
    api.mockRejectedValueOnce(new Error("rifiutata"));
    expect(await primaSchermata("it", "auto", ricerca)).toMatchObject({ config: { rules: { minLeadHours: 2 } }, prezzi: null });
  });
  it("un solo tempo massimo per catalogo e prezzi: quello che resta va ai prezzi, se è troppo poco si rinuncia", async () => {
    const lento = (ms: number) => async (_m: string, path: string) => {
      if (path.startsWith("/config")) await new Promise((f) => setTimeout(f, ms));
      return path.startsWith("/config") ? config : { results: [] };
    };
    api.mockImplementation(lento(100));
    await primaSchermata("it", "auto", ricerca, 1_000);
    expect(api.mock.calls[0]![5]).toBe(1_000);
    expect(api.mock.calls[1]![5]).toBeLessThanOrEqual(905);
    svuotaConfigInMemoria();
    api.mockClear();
    await primaSchermata("it", "auto", ricerca, 350);
    expect(chiamate()).toEqual(["/config?lang=it"]);
  });
});

describe("prezzi della pagina nel browser", () => {
  const chiave = chiaveRicerca(trip, "it");
  it("solo per la stessa ricerca, e con l'età contata dall'apertura della pagina", () => {
    const prezzi = { chiave: hashKey(chiave), auto: [] };
    vi.stubGlobal("window", {});
    expect(partenza(prezzi, chiave, prezzi.auto)).toEqual({ initialData: [], initialDataUpdatedAt: performance.timeOrigin });
    vi.unstubAllGlobals();
    expect(partenza(prezzi, chiaveRicerca({ ...trip, timeTo: "11:00" }, "it"), prezzi.auto)).toEqual({});
    expect(partenza(prezzi, chiaveRicerca(trip, "en"), prezzi.auto)).toEqual({});
    expect(partenza(null, chiave, undefined)).toEqual({});
  });
  it("un giorno che non esiste non resta nella ricerca", () => {
    expect(leggiRicerca({ dal: "2027-02-31", al: "2028-02-29" })).toEqual({ al: "2028-02-29" });
    expect(leggiRicerca({ dal: "9999-99-99", al: "0000-00-00" })).toEqual({});
  });
});

it("una data svuotata o illeggibile non rompe il riquadro di ricerca", async () => {
  const { aggiungiGiorni, leggiRicerca } = await import("./prenotazione");
  expect(aggiungiGiorni("", 3)).toBe("");
  expect(aggiungiGiorni("2027-02-27", 3)).toBe("2027-03-02");
  expect(leggiRicerca({ da: "<script>", dal: "x", al: "2027-02-31" })).toEqual({});
});
