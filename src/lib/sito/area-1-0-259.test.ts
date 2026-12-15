import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

// Le funzioni del server chiamano il gestionale: qui si prova solo la logica pura, senza rete.
vi.mock("@/lib/werent-api.server", () => ({
  WerentApiError: class extends Error {},
  werentApi: vi.fn(),
  werentApiFile: vi.fn(),
}));

import { gruppiRecapiti } from "@/components/sito/sedi";
import { CODICI_LINGUA } from "@/i18n/lingue";
import { percorsoPrivato } from "@/lib/percorsi-privati";
import { ERRORI_AREA, TIPI_DOCUMENTO, chiaveErroreArea, codiceErrore, codiceErroreCaricamento, emailValida, linkSito, passwordDebole, pulisciNoleggio, schemaProfilo, ultimoPerTipo } from "@/lib/sito/area";
import { CAMPI_OBBLIGATORI, TIPI_DOCUMENTO_IDENTITA, campiConducenteSbagliati, cosaRifare, gettoneCheckin, giaSalvato, passoAttivo, pulisciCheckin } from "@/lib/sito/checkin";
import { MAX_FILE, problemaFile, tipoDaContenuto } from "@/lib/sito/file";
import { base64urlInBuffer, bufferInBase64url, opzioniAccesso, opzioniCreazione } from "@/lib/sito/passkey";
import { buildAutoRentalJsonLd } from "@/lib/seo";
import { PAGINE_CON_CODICI } from "@/lib/tracking";
import type { WBranch } from "@/lib/werent-booking.functions";

const radice = path.resolve(import.meta.dirname, "../..");
const testi = Object.fromEntries(CODICI_LINGUA.map((c) => [c, JSON.parse(readFileSync(path.join(radice, "i18n/sito", `${c}.json`), "utf8")) as Record<string, string>]));
const byte = (...b: number[]) => new Uint8Array(b);

describe("errori dell'area cliente e del check-in (1.0.259)", () => {
  it("ogni codice ha il testo nelle 9 lingue", () => {
    for (const c of ERRORI_AREA) for (const l of CODICI_LINGUA) expect(testi[l]![`sito.errori.${c}`], `${l} ${c}`).toBeTruthy();
  });
  it("codici sconosciuti: per stato, mai il messaggio italiano del gestionale", () => {
    expect(codiceErrore("invalid_code", 400)).toBe("invalid_code");
    expect(codiceErrore("driver_troppo_giovane", 422)).toBe("driver_troppo_giovane");
    expect(codiceErrore("driver_nuovo_motivo", 422)).toBe("invalid_driver");
    expect(codiceErrore("boh", 429)).toBe("too_many_attempts");
    expect(codiceErrore("boh", 422)).toBe("invalid_data");
    expect(codiceErrore("unauthorized", 401)).toBe("unreachable");
    expect(codiceErrore("passkeys_unavailable", 503)).toBe("passkeys_unavailable");
    expect(codiceErrore("boh", 503)).toBe("unreachable");
  });
  it("testi usati con chiavi composte: presenti in ogni lingua", () => {
    const chiavi = [
      ...TIPI_DOCUMENTO.map((k) => `sito.documenti.tipo.${k}`),
      ...TIPI_DOCUMENTO_IDENTITA.map((_, i) => `sito.checkin.tipo_id.${i}`),
      ...["da_verificare", "verificato"].map((k) => `sito.documenti.stato.${k}`),
      ...["persona", "patente", "documento", "contatti"].map((k) => `sito.checkin.gruppo.${k}`),
      ...[...CAMPI_OBBLIGATORI, "birthPlace", "nationality", "email", "phone", "licenseCategory", "licenseIssuedOn", "idDocumentIssuedBy", "idDocumentIssuedOn", "residenceAddress", "residenceCountry"].map((k) => `sito.checkin.campo.${k}`),
      ...["phone", "addressLine", "postalCode", "city", "province", "country"].map((k) => `sito.profilo.${k}`),
      "sito.accedi.modo_codice",
      "sito.accedi.modo_password",
      "sito.area.scheda.sicurezza",
    ];
    for (const k of chiavi) for (const l of CODICI_LINGUA) expect(testi[l]![k], `${l} ${k}`).toBeTruthy();
  });
});

describe("link «Gestisci» e check-in del gestionale", () => {
  it("prende numero e gettone solo dai percorsi attesi", () => {
    expect(linkSito("https://www.werentsrl.com/prenotazione/WR-2027-000123?t=abcdefghij1234", "prenotazione")).toEqual({ code: "WR-2027-000123", t: "abcdefghij1234" });
    expect(linkSito("https://www.werentsrl.com/en/checkin/wr-2027-000123?t=abcdefghij1234", "checkin")).toEqual({ code: "WR-2027-000123", t: "abcdefghij1234" });
    for (const u of ["https://www.werentsrl.com/prenotazione/WR-1?t=corto", "https://www.werentsrl.com/altro/WR-2027-000123?t=abcdefghij1234", "javascript:alert(1)", "", null, "https://x.test/prenotazione/WR-2027-000123?t=abc%20defghij"]) expect(linkSito(u, "prenotazione"), String(u)).toBeNull();
  });
  it("noleggio: sede, categoria e link; valori mancanti senza errori", () => {
    const r = pulisciNoleggio({ code: "WR-1", status: "confermata", pickupAt: "a", returnAt: "b", totalCents: 100, branchName: "Sede", categoryName: "Economy", manageUrl: "https://s.test/prenotazione/WR-2027-1?t=abcdefghij12", checkinUrl: null });
    expect(r).toMatchObject({ pickupBranchName: "Sede", categoryName: "Economy", checkin: null, gestisci: { code: "WR-2027-1", t: "abcdefghij12" } });
    expect(pulisciNoleggio({}).gestisci).toBeNull();
  });
});

describe("profilo e password", () => {
  it("solo i campi che il gestionale lascia cambiare; vuoto = togli", () => {
    expect(schemaProfilo.safeParse({ firstName: "X" }).success).toBe(false);
    expect(schemaProfilo.safeParse({ email: "a@b.it" }).success).toBe(false);
    expect(schemaProfilo.parse({ phone: " ", city: "", country: "it", marketingConsent: true })).toEqual({ phone: null, city: null, country: "IT", marketingConsent: true });
    expect(schemaProfilo.safeParse({ phone: "123" }).success).toBe(false);
    expect(schemaProfilo.safeParse({ country: "ITA" }).success).toBe(false);
  });
  it("password: almeno 12 caratteri e diversa dall'email", () => {
    expect(passwordDebole("corta")).toBe(true);
    expect(passwordDebole("persona@example.test", "Persona@example.test")).toBe(true);
    expect(passwordDebole("una frase lunga")).toBe(false);
  });
});

describe("file dei documenti", () => {
  it("riconosce JPEG, PNG e PDF dal contenuto, rifiuta il resto", () => {
    expect(tipoDaContenuto(byte(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(tipoDaContenuto(byte(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(tipoDaContenuto(byte(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31))).toBe("application/pdf");
    expect(problemaFile(byte(0x47, 0x49, 0x46))).toBe("invalid_file_type");
    expect(problemaFile(new Uint8Array(0))).toBe("invalid_file_type");
    const grande = new Uint8Array(MAX_FILE + 1);
    grande.set([0xff, 0xd8, 0xff]);
    expect(problemaFile(grande)).toBe("file_too_large");
  });
  it("ultimo documento per tipo", () => {
    const u = ultimoPerTipo([
      { kind: "patente_fronte", uploadedAt: "2026-12-01T00:00:00Z", id: 1 },
      { kind: "patente_fronte", uploadedAt: "2026-12-02T00:00:00Z", id: 2 },
      { kind: "altro", uploadedAt: "2026-12-03T00:00:00Z", id: 3 },
    ]);
    expect(u.patente_fronte?.id).toBe(2);
    expect(Object.keys(u)).toEqual(["patente_fronte"]);
  });
});

describe("passkey: conversioni WebAuthn senza librerie", () => {
  it("base64url andata e ritorno", () => {
    const b = byte(0, 1, 250, 251, 252, 253, 254, 255);
    const t = bufferInBase64url(b);
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(new Uint8Array(base64urlInBuffer(t))).toEqual(b);
  });
  it("opzioni JSON del gestionale → buffer del browser", () => {
    const c = opzioniCreazione({ challenge: "AAEC", user: { id: "YWJj", name: "x", displayName: "X" }, excludeCredentials: [{ type: "public-key", id: "AQI" }] });
    expect(new Uint8Array(c.challenge as ArrayBuffer)).toEqual(byte(0, 1, 2));
    expect(new TextDecoder().decode(c.user.id as ArrayBuffer)).toBe("abc");
    expect(new Uint8Array(c.excludeCredentials![0]!.id as ArrayBuffer)).toEqual(byte(1, 2));
    expect(opzioniAccesso({ challenge: "AAEC" }).allowCredentials).toEqual([]);
  });
});

describe("check-in online (P11)", () => {
  const conducente = { firstName: "Nome", lastName: "Prova", birthDate: "1990-01-01", licenseNumber: "PROVA1234", licenseCountry: "it", licenseIssuedBy: "MIT", licenseExpiresOn: "2030-01-01", idDocumentType: "Passaporto", idDocumentNumber: "AA1234", idDocumentExpiresOn: "2030-01-01" };
  it("controllo del conducente come il gestionale: obbligatori e facoltativi vuoti", () => {
    expect(campiConducenteSbagliati({ ...conducente, email: "", phone: "", licenseIssuedOn: "" })).toEqual([]);
    expect(campiConducenteSbagliati({ ...conducente, licenseCountry: "ITA", licenseNumber: "1" }).sort()).toEqual(["licenseCountry", "licenseNumber"]);
  });
  it("stato ripulito: passi, condizioni, dichiarazioni, risposte strane", () => {
    const st = pulisciCheckin({ code: "WR-1", open: true, maxDrivers: 4, steps: { dati: true, documenti: false, firma: false }, drivers: [{ n: 2 }, { n: 1, documents: [{ id: "a", kind: "patente_fronte", status: "verificato", uploadedAt: "x" }] }], terms: { version: "1", title: "T", body: "testo", declarations: [{ key: "a", title: "A" }, { key: "b", required: false }, { title: "senza chiave" }] } });
    expect(st.drivers.map((d) => d.n)).toEqual([1, 2]);
    expect(st.terms?.declarations.map((d) => [d.key, d.required])).toEqual([["a", true], ["b", false]]);
    expect(passoAttivo(st)).toBe("documenti");
    expect(passoAttivo({ steps: { dati: true, documenti: true, firma: true } })).toBe("fatto");
    expect(pulisciCheckin({}).terms).toBeNull();
  });
});

describe("recapiti delle sedi (decisione del 15/12/2026)", () => {
  it("senza gestionale: Cagliari e Olbia insieme, Milano Linate da sola", () => {
    const g = gruppiRecapiti(null);
    expect(g.map((x) => [x.nomi, x.telefono, x.whatsapp])).toEqual([
      [["Cagliari", "Olbia"], "+39 389 286 5597", "393892865597"],
      [["Milano Linate"], "+39 392 899 3220", "393928993220"],
    ]);
  });
  it("il whatsapp del gestionale ha la precedenza, il resto è il ripiego", () => {
    const sede = (code: string, altro: object) => ({ code, name: code, phone: null, mobile: null, whatsapp: null, ...altro }) as unknown as WBranch;
    const g = gruppiRecapiti([sede("CAG", {}), sede("LIN", { whatsapp: "+39 000 000 0009" })]);
    expect(g.find((x) => x.codici.includes("LIN"))).toMatchObject({ telefono: "+39 392 899 3220", whatsapp: "390000000009" });
    expect(g.find((x) => x.codici.includes("CAG"))?.whatsapp).toBe("393892865597");
  });
});

describe("correzioni della revisione del 15/12/2026", () => {
  it("M1: «non trovato» nell'area non parla della prenotazione del link", () => {
    expect(chiaveErroreArea("not_found")).toBe("sito.errori.not_found");
    expect(chiaveErroreArea("not_found", "checkin")).toBe("sito.errori.checkin_not_found");
    expect(chiaveErroreArea("link_expired", "checkin")).toBe("sito.errori.link_expired");
    for (const l of CODICI_LINGUA) expect(testi[l]!["sito.errori.not_found"], l).not.toBe(testi[l]!["sito.errori.checkin_not_found"]);
  });
  it("M7: nessun orario fisso nei dati strutturati delle sedi", () => {
    const ld = buildAutoRentalJsonLd();
    expect(ld).toHaveLength(3);
    expect(JSON.stringify(ld)).not.toMatch(/openingHours|07:00|01:30/);
    expect(JSON.stringify(ld)).toContain("GeoCoordinates");
  });
  it("B2: email controllata come nel server", () => {
    for (const v of ["persona@example.test", " Persona.Prova+a@example.test "]) expect(emailValida(v), v).toBe(true);
    for (const v of ["a@b.c", "a..b@example.test", "persona@example,test", "pèrsona@example.test", "", "a@b"]) expect(emailValida(v), v).toBe(false);
  });
  it("B3: limite giornaliero dei file distinto dai tentativi ogni 15 minuti", () => {
    expect(codiceErroreCaricamento("too_many_attempts", 429, "Troppi caricamenti oggi: riprova domani o porta i documenti al banco")).toBe("too_many_uploads");
    expect(codiceErroreCaricamento("too_many_attempts", 429, "Troppi tentativi: riprova più tardi")).toBe("too_many_attempts");
    expect(codiceErroreCaricamento("site_test_member_write", 409, "x")).toBe("site_test_member_write");
  });
  it("B4: il gettone già letto non si perde quando sparisce dall'indirizzo", () => {
    expect(gettoneCheckin("gettone-dal-link", "gettone-in-memoria", null)).toBe("gettone-dal-link");
    expect(gettoneCheckin(undefined, "gettone-in-memoria", "gettone-gia-letto")).toBe("gettone-gia-letto");
    expect(gettoneCheckin(undefined, "gettone-in-memoria", null)).toBe("gettone-in-memoria");
    expect(gettoneCheckin(undefined, null, "gettone-gia-letto")).toBe("gettone-gia-letto");
    expect(gettoneCheckin(undefined, null, null)).toBeNull();
    expect(gettoneCheckin("corto", null, null)).toBeNull();
  });
  it("check-in: dati facoltativi già salvati, solo se il campo è vuoto e la persona è la stessa", () => {
    const d = pulisciCheckin({ drivers: [{ n: 1, birthDate: "1990-01-01", saved: ["phone", 3] }, { n: 2 }] }).drivers;
    expect(d[0]!.saved).toEqual(["phone"]);
    expect(d[1]!.saved).toEqual([]);
    expect(giaSalvato(d[0], { birthDate: "1990-01-01", phone: "" }, "phone")).toBe(true);
    expect(giaSalvato(d[0], { birthDate: "1990-01-01", phone: "1" }, "phone")).toBe(false);
    expect(giaSalvato(d[0], { birthDate: "1991-01-01", phone: "" }, "phone")).toBe(false);
    expect(giaSalvato(d[0], { birthDate: "1990-01-01" }, "email")).toBe(false);
    expect(giaSalvato(undefined, {}, "phone")).toBe(false);
  });
  it("check-in senza condizioni pubblicate: dopo i documenti non resta niente da fare dal sito", () => {
    const steps = { dati: true, documenti: true, firma: false };
    expect(passoAttivo({ steps, terms: null })).toBe("fatto");
    expect(passoAttivo({ steps })).toBe("firma");
  });
});

describe("pagine private", () => {
  it("rotte dei file e scheda della sicurezza senza cache né motori; check-in senza gettone nella misurazione", () => {
    for (const p of ["/api/sito/area/documenti", "/api/sito/checkin/WR-1/documenti", "/area/sicurezza", "/zh/area/sicurezza"]) expect(percorsoPrivato(p), p).toBe(true);
    expect(percorsoPrivato("/api/public/stripe/webhook")).toBe(false);
    expect(PAGINE_CON_CODICI.test("/ar/checkin/WR-1")).toBe(true);
  });
});

// (gestionale 1.0.260) Dopo aver salvato un conducente si dice cosa va rifatto, solo se prima era fatto.
describe("check-in: cosa rifare dopo un cambio (1.0.260)", () => {
  const passi = (documenti: boolean, firma: boolean) => ({ steps: { dati: true, documenti, firma } });
  it("foto e accettazione annullate", () => {
    expect(cosaRifare(passi(true, true), passi(false, false))).toEqual({ foto: true, firma: true });
    expect(cosaRifare(passi(true, true), passi(true, false))).toEqual({ foto: false, firma: true });
  });
  it("niente da rifare se lo stato non torna indietro", () => {
    expect(cosaRifare(passi(false, false), passi(false, false))).toBeNull();
    expect(cosaRifare(passi(true, false), passi(true, true))).toBeNull();
  });
  it("429 too_many_uploads è il limite del giorno, non quello dei tentativi", () => {
    expect(codiceErroreCaricamento("too_many_uploads", 429, "x")).toBe("too_many_uploads");
    expect(codiceErroreCaricamento("too_many_attempts", 429, "Troppi tentativi: riprova più tardi")).toBe("too_many_attempts");
  });
});
