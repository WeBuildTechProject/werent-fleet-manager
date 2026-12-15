import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

// Funzioni della 1.0.264 del gestionale (segnalazioni con foto, cambio date, canoni): logica e chiamate, senza rete.
const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerOnlyFn: (f: unknown) => f,
  createServerFn: () => {
    let valida = (x: unknown) => x;
    const b = {
      inputValidator: (v: (x: unknown) => unknown) => ((valida = v), b),
      handler: (h: (c: { data: unknown }) => unknown) => async (o?: { data?: unknown }) => h({ data: valida(o?.data) }),
    };
    return b;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({ getCookie: () => "s.sessione-finta-0000000001", setCookie: vi.fn(), deleteCookie: vi.fn() }));
vi.mock("@/lib/antispam.server", () => ({ allow: () => true, clientIp: () => "203.0.113.1" }));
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

import { CODICI_LINGUA } from "@/i18n/lingue";
import { WerentApiError } from "@/lib/werent-api.server";

import type { AreaNoleggio } from "./area";
import { cambioPreventivo, cambioRichiedi, giornoEOra, percheNo, richiestaDaMostrare } from "./cambio-date";
import { perCheChiuso } from "./checkin";
import { chiaveInvio, inviaConChiave, type Invio } from "./chiave-invio";
import { istanteLungo } from "./formati";
import { ERRORI_CON_TESTO, motivoNonDisponibile } from "./prenotazione";
import { STATI_SEGNALAZIONE, TIPI_SEGNALAZIONE, areaMandaSegnalazione, fotoEscluse, noleggioProposto, schemaSegnalazione, segnalabili } from "./segnalazioni";

beforeEach(() => void api.mockReset());
const noleggio = (x: Partial<AreaNoleggio>) => ({ code: "WR-1", status: "confermata", pickupAt: "2027-03-01T09:00:00Z", returnAt: "2027-03-05T09:00:00Z", ...x }) as AreaNoleggio;

describe("chiave di invio", () => {
  it("la stessa per lo stesso invio ripetuto, nuova se cambia un dato o dopo un invio riuscito", () => {
    let n = 0;
    const nuova = () => `web-chiave-${++n}`;
    const a = chiaveInvio(null, { testo: "uno" }, nuova);
    expect(chiaveInvio(a, { testo: "uno" }, nuova).chiave).toBe(a.chiave);
    expect(chiaveInvio(a, { testo: "due" }, nuova).chiave).not.toBe(a.chiave);
    expect(chiaveInvio(null, { testo: "uno" }, nuova).chiave).not.toBe(a.chiave);
  });
});

describe("invio con la chiave", () => {
  const posto = (): { current: Invio | null } => ({ current: null });
  it("chiave rifiutata perché usata con altri dati: una nuova e un solo nuovo invio", async () => {
    const chiavi: string[] = [];
    const sempre = async (k: string) => (chiavi.push(k), { ok: false, code: "idempotency_mismatch" });
    expect(await inviaConChiave(posto(), { a: 1 }, sempre)).toEqual({ ok: false, code: "idempotency_mismatch" });
    expect(new Set(chiavi).size).toBe(2);
    expect(chiavi).toHaveLength(2);
  });
  it("gli altri errori non si rimandano; se la risposta si perde resta la stessa chiave", async () => {
    const p = posto();
    const chiavi: string[] = [];
    await expect(inviaConChiave(p, { a: 1 }, async (k) => (chiavi.push(k), Promise.reject(new Error("rete"))))).rejects.toThrow("rete");
    await inviaConChiave(p, { a: 1 }, async (k) => (chiavi.push(k), { ok: false, code: "unreachable" }));
    expect(chiavi).toHaveLength(2);
    expect(chiavi[0]).toBe(chiavi[1]);
  });
});

describe("segnalazioni", () => {
  it("foto oltre l'ottava: quante restano fuori", () => {
    expect([fotoEscluse(0, 8), fotoEscluse(6, 5), fotoEscluse(8, 1)]).toEqual([0, 3, 1]);
  });
  const dati = { reservationCode: "WR-1", type: "danno", message: "Graffio sulla porta", lang: "en" };
  it("le domande dell'urgenza sono obbligatorie solo per guasto e incidente", () => {
    expect(schemaSegnalazione.safeParse(dati).success).toBe(true);
    expect(schemaSegnalazione.safeParse({ ...dati, type: "guasto" }).success).toBe(false);
    expect(schemaSegnalazione.safeParse({ ...dati, type: "guasto", vehicleDrivable: false }).success).toBe(true);
    expect(schemaSegnalazione.safeParse({ ...dati, type: "incidente", vehicleDrivable: true }).success).toBe(false);
    expect(schemaSegnalazione.safeParse({ ...dati, type: "incidente", vehicleDrivable: true, injuries: false }).success).toBe(true);
  });
  it("si segnala solo su noleggi veri; già scelto quello in corso o l'unico", () => {
    const tutti = [noleggio({ code: "A" }), noleggio({ code: "B", status: "in_corso" }), noleggio({ code: "C", status: "annullata" }), noleggio({ code: "D", status: "no_show" })];
    expect(segnalabili(tutti).map((x) => x.code)).toEqual(["A", "B"]);
    const adesso = Date.parse("2026-12-15T12:00:00Z");
    expect(noleggioProposto(segnalabili(tutti), adesso)).toBe("B");
    expect(noleggioProposto([noleggio({ code: "A" })], adesso)).toBe("A");
    expect(noleggioProposto([noleggio({ code: "A" }), noleggio({ code: "B" })], adesso)).toBe("");
  });
  it("chiave di invio e sessione nelle intestazioni; i rifiuti hanno il loro codice", async () => {
    api.mockResolvedValueOnce({ report: { code: "RS-2026-000001", urgent: true, photos: 0 } });
    const r = await areaMandaSegnalazione({ data: { chiave: "web-12345678", dati } });
    expect(r).toMatchObject({ ok: true, data: { code: "RS-2026-000001", urgent: true } });
    expect(api.mock.calls[0]![3]).toEqual({ "x-member-token": "s.sessione-finta-0000000001", "idempotency-key": "web-12345678" });
    for (const [status, code] of [[503, "reports_unavailable"], [429, "too_many_reports"], [422, "customer_email_missing"]] as const) {
      api.mockRejectedValueOnce(new WerentApiError(status, code, "x"));
      expect(await areaMandaSegnalazione({ data: { chiave: "web-12345678", dati } })).toEqual({ ok: false, code });
    }
  });
});

describe("codici della 1.0.268, con ripiego", () => {
  it("ritiro o riconsegna nel motivo; senza reasonLeg il testo di prima", () => {
    const m = (reasonCode: string, reasonLeg?: string | null) => motivoNonDisponibile({ reason: "x", reasonCode, ...(reasonLeg === undefined ? {} : { reasonLeg }) }).chiave;
    expect(m("branch_closed_season", "return")).toBe("sito.motivo.stagione.return");
    expect(m("after_hours_slot", "pickup")).toBe("sito.motivo.orario.pickup");
    expect(m("branch_closed_season")).toBe("sito.errori.branch_closed_season");
    expect(m("after_hours_slot", "altro")).toBe("sito.errori.after_hours_slot");
    expect(m("one_way_not_allowed", "return")).toBe("sito.errori.one_way_not_allowed");
  });
  it("check-in chiuso: codice, poi frase italiana, poi testo generale", () => {
    expect(perCheChiuso({ closedReason: "Frase", closedReasonCode: "consegnata" }, "it")).toEqual({ chiave: "sito.checkin.chiuso.consegnata" });
    expect(perCheChiuso({ closedReason: "Frase", closedReasonCode: null }, "it")).toEqual({ testo: "Frase" });
    expect(perCheChiuso({ closedReason: "Frase", closedReasonCode: "nuovo" }, "de")).toEqual({ chiave: "sito.errori.checkin_closed" });
  });
});

describe("cambio date", () => {
  it("prenotazione di un broker: testo suo e niente telefono; importata: si chiama la sede", () => {
    expect(percheNo("broker")).toEqual({ chiave: "sito.cambio.broker", telefono: false });
    expect(percheNo("importata")).toEqual({ chiave: "sito.errori.change_not_possible", telefono: true });
    expect(percheNo("richiesta_aperta")).toBeNull();
  });
  it("la richiesta appena mandata si vede finché la prenotazione riletta non la porta", () => {
    const r = (code: string, status = "ricevuta") => ({ code, status, pickupAt: "", returnAt: "" });
    expect(richiestaDaMostrare(null, r("RS-2"))?.code).toBe("RS-2");
    expect(richiestaDaMostrare(r("RS-1", "chiusa"), r("RS-2"))?.code).toBe("RS-2");
    expect(richiestaDaMostrare(r("RS-2", "chiusa"), r("RS-2"))?.status).toBe("chiusa");
    expect(richiestaDaMostrare(r("RS-1"), null)?.code).toBe("RS-1");
  });
  it("date per esteso, all'ora di Roma", () => {
    expect(istanteLungo("2027-03-28T08:00:00Z", "it-IT")).toMatch(/28 marzo 2027.*10:00/);
  });
  const base = { code: "WR-1", t: "gettone-di-prova", dal: "2027-03-28", oraDal: "10:00", al: "2027-03-30", oraAl: "09:30", lang: "fr" };
  it("ora di Roma nei due versi, anche con il cambio dell'ora legale", async () => {
    expect(giornoEOra("2027-03-27T09:00:00Z")).toEqual({ giorno: "2027-03-27", ora: "10:00" });
    expect(giornoEOra("2027-03-28T08:00:00Z")).toEqual({ giorno: "2027-03-28", ora: "10:00" });
    api.mockResolvedValueOnce({ available: true });
    await cambioPreventivo({ data: base });
    expect(api.mock.calls[0]!.slice(0, 3)).toEqual(["POST", "/bookings/WR-1/modifica/preventivo", { t: "gettone-di-prova", pickupAt: "2027-03-28T08:00:00.000Z", returnAt: "2027-03-30T07:30:00.000Z", lang: "fr" }]);
  });
  it("la richiesta parte con la sua chiave", async () => {
    api.mockResolvedValueOnce({ code: "RS-2026-000002" });
    expect(await cambioRichiedi({ data: { ...base, message: " Arrivo dopo ", chiave: "web-12345678" } })).toEqual({ ok: true, data: { code: "RS-2026-000002", status: "ricevuta", pickupAt: "2027-03-28T08:00:00.000Z", returnAt: "2027-03-30T07:30:00.000Z" } });
    expect(api.mock.calls[0]![2]).toMatchObject({ message: "Arrivo dopo" });
    expect(api.mock.calls[0]![3]).toEqual({ "idempotency-key": "web-12345678" });
  });
});

it("tipi, stati ed errori hanno il testo nelle 9 lingue", () => {
  for (const l of CODICI_LINGUA) {
    const testi = JSON.parse(readFileSync(path.join(import.meta.dirname, "../../i18n/sito", `${l}.json`), "utf8")) as Record<string, string>;
    for (const k of [...TIPI_SEGNALAZIONE.map((x) => `sito.segnala.tipo.${x}`), ...STATI_SEGNALAZIONE.map((x) => `sito.segnala.stato.${x}`), ...ERRORI_CON_TESTO.map((x) => `sito.errori.${x}`), "sito.cambio.broker", ...["stagione", "orario"].flatMap((x) => [`sito.motivo.${x}.pickup`, `sito.motivo.${x}.return`]), ...["stato", "consegnata", "iniziata"].map((x) => `sito.checkin.chiuso.${x}`)])
      expect(testi[k], `${l} ${k}`).toBeTruthy();
    // Le date che valgono sono scritte nella frase, non «qui sopra».
    for (const s of ["ricevuta", "in_gestione", "chiusa"]) expect(testi[`sito.cambio.stato.${s}`], `${l} ${s}`).toMatch(/\{dal\}.*\{al\}/);
  }
});
