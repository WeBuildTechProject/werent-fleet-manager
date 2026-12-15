import { afterEach, describe, expect, it, vi } from "vitest";

import { ANTEPRIMA_SCADUTA, codiceEccezione, fetchSito, statoLettura } from "./chiamate";

afterEach(() => vi.unstubAllGlobals());
const pagina = (anteprima: boolean) => vi.stubGlobal("window", { __WERENT__: { siteUrl: "https://x.test", anteprima } });

describe("accesso all'anteprima scaduto (B6)", () => {
  it("nell'anteprima il rimando del cancello non si segue e diventa «accesso scaduto»", async () => {
    pagina(true);
    const f = vi.fn(async (_u: unknown, _i?: RequestInit) => ({ type: "opaqueredirect" }) as Response);
    vi.stubGlobal("fetch", f);
    const e = await fetchSito("/api/x", { method: "POST" }).catch((x: unknown) => x);
    expect(codiceEccezione(e)).toBe(ANTEPRIMA_SCADUTA);
    expect(f.mock.calls[0]![1]).toEqual({ method: "POST", redirect: "manual" });
  });
  it("risposta normale e sito vero: niente cambia", async () => {
    const buona = new Response("ok");
    const f = vi.fn(async (_u: unknown, _i?: RequestInit) => buona);
    vi.stubGlobal("fetch", f);
    pagina(true);
    expect(await fetchSito("/api/x")).toBe(buona);
    pagina(false);
    expect(await fetchSito("/api/x", { method: "POST" })).toBe(buona);
    expect(f.mock.calls[1]![1]).toEqual({ method: "POST" });
  });
  it("gli altri errori restano «non raggiungibile»", () => {
    expect(codiceEccezione(new TypeError("Failed to fetch"))).toBe("unreachable");
    expect(codiceEccezione(null)).toBe("unreachable");
  });
});

describe("ultimo stato valido dopo una lettura andata male (M4)", () => {
  it("si tengono i dati di prima e l'errore va a parte", () => {
    const nuovo = { a: 1 };
    const prima = { a: 0 };
    expect(statoLettura({ data: { ok: true, data: nuovo }, error: null }, prima)).toEqual({ dati: nuovo, errore: null });
    expect(statoLettura({ data: { ok: false, code: "unreachable" }, error: null }, prima)).toEqual({ dati: prima, errore: "unreachable" });
    expect(statoLettura({ data: { ok: true, data: prima }, error: new Error(ANTEPRIMA_SCADUTA) }, prima)).toEqual({ dati: prima, errore: ANTEPRIMA_SCADUTA });
    expect(statoLettura({ data: { ok: false, code: "member_auth" }, error: null }, null)).toEqual({ dati: null, errore: "member_auth" });
    expect(statoLettura({ data: undefined, error: null }, null)).toEqual({ dati: null, errore: null });
  });
});
