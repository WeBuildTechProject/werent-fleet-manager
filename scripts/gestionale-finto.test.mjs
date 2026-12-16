// Il gestionale finto delle prove risponde come il contratto della 1.0.259 (API-SITO §3quinquies) nei casi aggiunti con la
// revisione del 15/12/2026. Nessun dato vero: cliente, prenotazione e documenti inventati.
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

let figlio;
let base;
const chiama = async (metodo, p, corpo, altro = {}) => {
  const file = corpo instanceof Uint8Array;
  const r = await fetch(`${base}${p}`, { method: metodo, headers: { authorization: "Bearer wr_prova_chiave-finta", "content-type": file ? "image/jpeg" : "application/json", ...altro }, ...(corpo ? { body: file ? corpo : JSON.stringify(corpo) } : {}) });
  return { status: r.status, j: await r.json() };
};
const api = (m, p, c, h) => chiama(m, `/api/public/v1${p}`, c, h);
const config = (c) => chiama("POST", "/__prova/config", c);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const EMAIL = "cliente.prova@example.test";

beforeAll(async () => {
  const porta = await new Promise((ok) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
  base = `http://localhost:${porta}`;
  figlio = spawn(process.execPath, [path.resolve(import.meta.dirname, "gestionale-finto.mjs")], { env: { ...process.env, PORT_FINTO: String(porta), WERENT_API_KEY: "wr_prova_chiave-finta" }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${base}/__prova/stato`).then((r) => r.ok, () => false)) return;
    await new Promise((ok) => setTimeout(ok, 100));
  }
  throw new Error("il gestionale finto non parte");
}, 20_000);
afterAll(() => figlio?.kill());
beforeEach(() => chiama("POST", "/__prova/azzera"));

async function entra() {
  await api("POST", "/member/codice", { email: EMAIL });
  const { j } = await chiama("GET", `/__prova/codice?email=${EMAIL}`);
  const r = await api("POST", "/member/codice/verifica", { email: EMAIL, code: j.code });
  return { "x-member-token": r.j.session };
}
async function checkin() {
  const h = await entra();
  const { j } = await api("GET", "/member/rentals?lang=it", undefined, h);
  const u = new URL(j.rentals.find((r) => r.checkinUrl).checkinUrl);
  return { p: u.pathname, t: u.searchParams.get("t") };
}
const PERSONA = { firstName: "Persona", lastName: "Di Prova", birthDate: "1990-01-01", licenseNumber: "PROVA12345", licenseCountry: "IT", licenseIssuedBy: "Ufficio di prova", licenseExpiresOn: "2035-01-01", idDocumentType: "Passaporto", idDocumentNumber: "AA00000", idDocumentExpiresOn: "2035-01-01" };

it("chiave di prova: password, reimposta, profilo e documenti in sola lettura; le letture restano", async () => {
  const h = await entra();
  await config({ siteTest: true });
  for (const r of [
    await api("POST", "/member/password", { password: "frase lunga di prova" }, h),
    await api("POST", "/member/password/reimposta", { email: EMAIL, code: "000000", password: "frase lunga di prova" }),
    await api("PATCH", "/member/profilo", { city: "Olbia" }, h),
    await api("POST", "/member/documenti?kind=patente_fronte", JPG, h),
  ])
    expect([r.status, r.j.error]).toEqual([409, "site_test_member_write"]);
  expect((await api("GET", "/member/profilo", undefined, h)).status).toBe(200);
});

it("passkey del sito vero: dall'anteprima non si toglie (409 site_test_member_write, 1.0.260)", async () => {
  const h = await entra();
  await config({ passkey: true });
  const k = (await api("POST", "/member/passkey/registrazione", { response: {}, name: "Prova" }, h)).j;
  await config({ siteTest: true, passkeyAltrove: true });
  const r = await api("DELETE", `/member/passkey/${k.id}`, undefined, h);
  expect([r.status, r.j.error]).toEqual([409, "site_test_member_write"]);
  expect((await api("GET", "/member/passkey", undefined, h)).j.passkeys).toHaveLength(1);
});

it("password dimenticata: con 422 weak_password il codice resta buono (1.0.260)", async () => {
  await api("POST", "/member/codice", { email: EMAIL, purpose: "password" });
  const { code } = (await chiama("GET", `/__prova/codice?email=${EMAIL}`)).j;
  expect((await api("POST", "/member/password/reimposta", { email: EMAIL, code, password: "corta" })).j.error).toBe("weak_password");
  expect((await api("POST", "/member/password/reimposta", { email: EMAIL, code, password: "frase lunga di prova" })).status).toBe(200);
});

it("conducente cambiato: accettazione annullata e foto della patente da rifare (1.0.260)", async () => {
  const { p, t } = await checkin();
  await api("PUT", `${p}/conducenti/1`, { t, ...PERSONA });
  for (const k of ["patente_fronte", "patente_retro", "documento_fronte", "documento_retro"]) await api("POST", `${p}/documenti?t=${t}&n=1&kind=${k}`, JPG);
  const { j } = await api("GET", `${p}?t=${t}`);
  const firma = { t, name: "Persona Di Prova", accept: true, acceptances: Object.fromEntries(j.terms.declarations.map((d) => [d.key, true])), termsVersion: j.terms.version };
  expect((await api("POST", `${p}/firma`, firma)).j.steps.firma).toBe(true);
  expect((await api("PUT", `${p}/conducenti/1`, { t, ...PERSONA })).j.steps).toEqual({ dati: true, documenti: true, firma: true });
  const r = await api("PUT", `${p}/conducenti/1`, { t, ...PERSONA, licenseNumber: "PROVA99999" });
  expect(r.j.steps).toEqual({ dati: true, documenti: false, firma: false });
  expect(r.j.signature).toBeNull();
  expect(r.j.drivers[0].documents.map((d) => d.kind).sort()).toEqual(["documento_fronte", "documento_retro"]);
});

it("limite giornaliero dei file: codice proprio (1.0.260)", async () => {
  const h = await entra();
  await config({ caricamentiMax: 1 });
  expect((await api("POST", "/member/documenti?kind=patente_fronte", JPG, h)).status).toBe(201);
  const r = await api("POST", "/member/documenti?kind=patente_retro", JPG, h);
  expect([r.status, r.j.error]).toEqual([429, "too_many_uploads"]);
  expect(r.j.message).toMatch(/caricamenti oggi/);
});

it("conducente: `saved` dice i nomi e un facoltativo vuoto non cancella", async () => {
  const { p, t } = await checkin();
  let r = await api("PUT", `${p}/conducenti/1`, { t, ...PERSONA, phone: "+39 000 000 0100" });
  expect(r.j.drivers[0].saved).toEqual(["phone"]);
  expect(r.j.drivers[0].phone).toBeUndefined();
  r = await api("PUT", `${p}/conducenti/1`, { t, ...PERSONA, phone: null, birthPlace: "Cagliari" });
  expect(r.j.drivers[0].saved).toEqual(["birthPlace", "phone"]);
});

it("condizioni: versione cambiata, versione giusta, non pubblicate", async () => {
  const { p, t } = await checkin();
  await api("PUT", `${p}/conducenti/1`, { t, ...PERSONA });
  for (const k of ["patente_fronte", "patente_retro", "documento_fronte", "documento_retro"]) expect((await api("POST", `${p}/documenti?t=${t}&n=1&kind=${k}`, JPG)).status).toBe(201);
  const { j } = await api("GET", `${p}?t=${t}`);
  const firma = { t, name: "Persona Di Prova", accept: true, acceptances: Object.fromEntries(j.terms.declarations.map((d) => [d.key, true])), termsVersion: j.terms.version };
  await config({ versioneCondizioni: "1.0-prova" });
  let r = await api("POST", `${p}/firma`, firma);
  expect([r.status, r.j.error]).toEqual([409, "terms_changed"]);
  await config({ condizioni: false });
  expect((await api("GET", `${p}?t=${t}`)).j.terms).toBeNull();
  r = await api("POST", `${p}/firma`, firma);
  expect([r.status, r.j.error]).toEqual([409, "no_legal_text"]);
  await config({ condizioni: true });
  r = await api("POST", `${p}/firma`, { ...firma, termsVersion: "1.0-prova" });
  expect(r.j.signature.termsVersion).toBe("condizioni_breve@1.0-prova");
});

it("account cambiato durante la chiamata: 409 account_changed una volta, con o senza le sessioni chiuse (1.0.261)", async () => {
  const h = await entra();
  await config({ accountCambiato: "tieni" });
  let r = await api("POST", "/member/password", { password: "frase lunga di prova" }, h);
  expect([r.status, r.j.error]).toEqual([409, "account_changed"]);
  expect((await api("GET", "/member/me", undefined, h)).status).toBe(200);
  await config({ accountCambiato: "chiudi" });
  r = await api("POST", "/member/password", { password: "frase lunga di prova" }, h);
  expect([r.status, r.j.error]).toEqual([409, "account_changed"]);
  expect((await api("GET", "/member/me", undefined, h)).j.error).toBe("member_auth");
});

it("conducente cambiato durante il caricamento: 409 driver_changed, poi la foto si ricarica (1.0.261)", async () => {
  const { p, t } = await checkin();
  await api("PUT", `${p}/conducenti/1`, { t, ...PERSONA });
  await config({ conducenteCambiato: true });
  const r = await api("POST", `${p}/documenti?t=${t}&n=1&kind=patente_fronte`, JPG);
  expect([r.status, r.j.error]).toEqual([409, "driver_changed"]);
  const { j } = await api("GET", `${p}?t=${t}`);
  expect([j.drivers[0].firstName, j.drivers[0].documents]).toEqual(["Altra", []]);
  expect((await api("POST", `${p}/documenti?t=${t}&n=1&kind=patente_fronte`, JPG)).status).toBe(201);
});

it("frasi di /search e righe di GET /bookings/:code come nel gestionale online (1.0.263), poi come nella 1.0.267", async () => {
  const PRENOTAZIONE = { pickupAt: "2027-03-01T09:00:00.000Z", returnAt: "2027-03-05T09:00:00.000Z", pickupBranchId: "11111111-1111-4111-8111-111111111111", returnBranchId: "11111111-1111-4111-8111-111111111111" };
  const motivo = async () => (await api("POST", "/search", PRENOTAZIONE)).j.results.find((r) => !r.available).reason;
  expect(await motivo()).toBe("Esaurita per queste date");
  await config({ motivo: "Età minima 23 anni" });
  expect(await motivo()).toBe("Età minima 23 anni");
  const righe = async () => (await api("GET", "/bookings/WR-PROVA-900001?t=gettone-di-gestione-area-0001")).j.lines;
  expect((await righe())[0]).toMatchObject({ kind: "noleggio" });
  expect((await righe())[0]).not.toHaveProperty("code");
  await config({ righeConCodice: true });
  expect((await righe())[0]).toMatchObject({ kind: "noleggio", code: "noleggio" });
});

// Differenze trovate con il gestionale vero in locale (16/12/2026): il finto rispondeva in un altro modo.
it("auto esaurita: il preventivo risponde 200 con available false, solo la prenotazione 409", async () => {
  const viaggio = { pickupAt: "2027-03-01T09:00:00.000Z", returnAt: "2027-03-05T09:00:00.000Z", pickupBranchId: "11111111-1111-4111-8111-111111111111", returnBranchId: "11111111-1111-4111-8111-111111111111", categoryId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", extras: [] };
  const q = await api("POST", "/quote", viaggio);
  expect([q.status, q.j.available, q.j.quote.totalCents > 0]).toEqual([200, false, true]);
  const b = await api("POST", "/bookings", viaggio, { "idempotency-key": "prova-esaurita" });
  expect([b.status, b.j.error]).toEqual([409, "not_available"]);
  await config({ motivo: "La sede è chiusa", motivoCodice: ["branch_closed_day"], motivoTutte: true });
  const { j } = await api("POST", "/search", viaggio);
  expect(j.results.every((r) => !r.available && r.reasonCode === "branch_closed_day")).toBe(true);
});

it("extra della seconda fascia: nel preventivo vale priceTier2Cents", async () => {
  const viaggio = { pickupAt: "2027-03-01T09:00:00.000Z", returnAt: "2027-03-05T09:00:00.000Z", pickupBranchId: "11111111-1111-4111-8111-111111111111", returnBranchId: "11111111-1111-4111-8111-111111111111", extras: [{ extraId: "c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2", quantity: 1 }] };
  const extra = async (categoryId) => (await api("POST", "/quote", { ...viaggio, categoryId })).j.quote.lines.find((l) => l.kind === "extra").totalCents;
  expect(await extra("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")).toBe(2500);
  expect(await extra("ffffffff-ffff-4fff-8fff-ffffffffffff")).toBe(3500);
});

it("check-in prima della 1.0.269: la stessa persona come aggiuntivo libera il posto del principale", async () => {
  const { p, t } = await checkin();
  await config({ prima269: true });
  await api("PUT", `${p}/conducenti/1`, { t, ...PERSONA });
  const { j } = await api("PUT", `${p}/conducenti/2`, { t, ...PERSONA });
  expect(j.drivers.map((d) => d.n)).toEqual([2]);
  expect(j.steps.dati).toBe(false);
});

it("1.0.269, check-in: conducente doppio e età della categoria rifiutati senza cambiare niente", async () => {
  const { p, t } = await checkin();
  await api("PUT", `${p}/conducenti/1`, { t, ...PERSONA });
  const doppio = await api("PUT", `${p}/conducenti/2`, { t, ...PERSONA });
  expect([doppio.status, doppio.j.error, doppio.j.details]).toEqual([422, "driver_duplicate", { n: 1 }]);
  const stessoNome = await api("PUT", `${p}/conducenti/2`, { t, ...PERSONA, licenseNumber: "PROVA99999" });
  expect(stessoNome.j.error).toBe("driver_duplicate");
  await config({ etaCategoria: 23 });
  const giovane = await api("PUT", `${p}/conducenti/2`, { t, ...PERSONA, licenseNumber: "PROVA99999", birthDate: "2004-06-01" });
  expect([giovane.status, giovane.j.error]).toEqual([422, "driver_age_category"]);
  expect(giovane.j.message).toContain("23 anni");
  expect((await api("GET", `${p}?t=${t}`)).j.drivers.map((d) => d.n)).toEqual([1]);
});

it("1.0.269, annullo: rifiutato con il motivo; prima il motivo non c'era", async () => {
  const { j } = await api("GET", "/member/rentals?lang=it", undefined, await entra());
  const u = new URL(j.rentals.find((r) => r.checkinUrl).checkinUrl);
  const [code, t] = [u.pathname.split("/").pop(), u.searchParams.get("t")];
  const leggi = async () => (await api("GET", `/bookings/${code}?t=${t}`)).j.cancellation;
  expect(await leggi()).toMatchObject({ possible: true, reason: null });
  await config({ annulloBlocco: "broker" });
  expect(await leggi()).toMatchObject({ possible: false, reason: "broker" });
  const r = await api("POST", `/bookings/${code}/cancel`, { t });
  expect([r.status, r.j.error, r.j.details]).toEqual([409, "not_cancellable", { reason: "broker" }]);
  await config({ prima269: true });
  expect((await leggi()).reason).toBeUndefined();
});

it("1.0.269, extra: giorni minimi in /config e nel preventivo", async () => {
  const viaggio = { pickupAt: "2027-03-01T09:00:00.000Z", returnAt: "2027-03-02T09:00:00.000Z", pickupBranchId: "11111111-1111-4111-8111-111111111111", returnBranchId: "11111111-1111-4111-8111-111111111111", categoryId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", extras: [{ extraId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", quantity: 1 }] };
  const totale = async () => (await api("POST", "/quote", viaggio)).j.quote.lines.find((l) => l.kind === "extra").totalCents;
  expect((await api("GET", "/config?lang=it")).j.extras[0].minChargeDays).toBe(3);
  expect(await totale()).toBe(2400);
  await config({ prima269: true });
  expect((await api("GET", "/config?lang=it")).j.extras[0]).not.toHaveProperty("minChargeDays");
  expect(await totale()).toBe(800);
});

it("1.0.270, annullo già in corso: 409 cancel_in_progress, poi le letture lo trovano annullato", async () => {
  const { j } = await api("GET", "/member/rentals?lang=it", undefined, await entra());
  const u = new URL(j.rentals.find((r) => r.checkinUrl).checkinUrl);
  const [code, t] = [u.pathname.split("/").pop(), u.searchParams.get("t")];
  await config({ annulloInCorso: 2 });
  const r = await api("POST", `/bookings/${code}/cancel`, { t });
  expect([r.status, r.j.error]).toEqual([409, "cancel_in_progress"]);
  const stato = async () => (await api("GET", `/bookings/${code}?t=${t}`)).j.state;
  expect([await stato(), await stato()]).toEqual(["confermata", "annullata"]);
});
