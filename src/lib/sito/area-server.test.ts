import { beforeEach, describe, expect, it, vi } from "vitest";

// Funzioni del server dell'area con il cookie e il gestionale finti: qui si prova l'esito vero di uscita e cambio password.
const { cookie, api } = vi.hoisted(() => ({ cookie: { valore: undefined as string | undefined }, api: vi.fn() }));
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
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: () => cookie.valore,
  setCookie: (_n: string, v: string) => void (cookie.valore = v),
  deleteCookie: () => void (cookie.valore = undefined),
}));
vi.mock("@/lib/antispam.server", () => ({ allow: () => true, clientIp: () => "203.0.113.1" }));
vi.mock("@/lib/werent-api.server", () => ({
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
}));

import { WerentApiError } from "@/lib/werent-api.server";

import { areaEsci, areaImpostaPassword, areaVerificaCodice } from "./area";

const VECCHIA = "s.sessione-finta-vecchia-0001";
const NUOVA = "s.sessione-finta-nuova-0002";
beforeEach(() => {
  cookie.valore = VECCHIA;
  api.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("uscita (M5)", () => {
  it("«su tutti i dispositivi» solo se il gestionale lo conferma; il cookie si toglie sempre", async () => {
    api.mockResolvedValueOnce({ ok: true });
    expect(await areaEsci()).toEqual({ ok: true, data: { ovunque: true } });
    expect(cookie.valore).toBeUndefined();
    for (const e of [new WerentApiError(503, "unreachable", "x"), new WerentApiError(401, "member_auth", "x")]) {
      cookie.valore = VECCHIA;
      api.mockRejectedValueOnce(e);
      expect(await areaEsci()).toEqual({ ok: true, data: { ovunque: false } });
      expect(cookie.valore).toBeUndefined();
    }
  });
  it("senza sessione non si chiama il gestionale e non si promette niente", async () => {
    cookie.valore = undefined;
    expect(await areaEsci()).toEqual({ ok: true, data: { ovunque: false } });
    expect(api).not.toHaveBeenCalled();
  });
});

describe("cambio della password (B1)", () => {
  const data = { password: "frase lunga di prova" };
  it("sessione nuova nel cookie, mai nella risposta", async () => {
    api.mockResolvedValueOnce({ session: NUOVA });
    const r = await areaImpostaPassword({ data });
    expect(r).toEqual({ ok: true, data: { cambiata: true, rientra: false } });
    expect(cookie.valore).toBe(NUOVA);
  });
  it("senza una sessione valida: password cambiata, cookie vecchio tolto, si rientra", async () => {
    api.mockResolvedValueOnce({ session: null });
    expect(await areaImpostaPassword({ data })).toEqual({ ok: true, data: { cambiata: true, rientra: true } });
    expect(cookie.valore).toBeUndefined();
  });
  it("dall'anteprima: 409 site_test_member_write e sessione tenuta", async () => {
    api.mockRejectedValueOnce(new WerentApiError(409, "site_test_member_write", "x"));
    expect(await areaImpostaPassword({ data })).toEqual({ ok: false, code: "site_test_member_write" });
    expect(cookie.valore).toBe(VECCHIA);
  });
});

describe("account cambiato durante la chiamata (gestionale 1.0.261)", () => {
  const cambiato = () => new WerentApiError(409, "account_changed", "I dati di accesso sono appena cambiati: riprova");
  it("sessione ancora buona: si riprova, il cookie resta", async () => {
    api.mockRejectedValueOnce(cambiato()).mockResolvedValueOnce({ name: "Cliente Di Prova" });
    expect(await areaImpostaPassword({ data: { password: "frase lunga di prova" } })).toEqual({ ok: false, code: "account_changed" });
    expect(api.mock.calls[1]?.slice(0, 2)).toEqual(["GET", "/member/me"]);
    expect(cookie.valore).toBe(VECCHIA);
  });
  it("sessione chiusa: cookie tolto, si torna all'accesso", async () => {
    api.mockRejectedValueOnce(cambiato()).mockRejectedValueOnce(new WerentApiError(401, "member_auth", "scaduto"));
    expect(await areaImpostaPassword({ data: { password: "frase lunga di prova" } })).toEqual({ ok: false, code: "member_auth" });
    expect(cookie.valore).toBeUndefined();
  });
  it("gestionale che non risponde alla verifica: la sessione non si butta", async () => {
    api.mockRejectedValueOnce(cambiato()).mockRejectedValueOnce(new WerentApiError(503, "unreachable", "giù"));
    expect(await areaImpostaPassword({ data: { password: "frase lunga di prova" } })).toEqual({ ok: false, code: "account_changed" });
    expect(cookie.valore).toBe(VECCHIA);
  });
  it("all'ingresso (senza sessione): il codice arriva alla pagina", async () => {
    cookie.valore = undefined;
    api.mockRejectedValueOnce(cambiato());
    expect(await areaVerificaCodice({ data: { email: "cliente.prova@example.test", code: "123456" } })).toEqual({ ok: false, code: "account_changed" });
  });
});
