/**
 * (revisione del 14/12/2026, punto basso) Nell'anteprima il tag Google non si carica. Finti `window` e `document`
 * minimi (ambiente node delle prove): si conta solo se lo script di googletagmanager viene aggiunto alla pagina.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

type Finta = { aggiunti: string[] };

function paginaFinta(hostname: string, anteprima: boolean): Finta {
  const finta: Finta = { aggiunti: [] };
  vi.stubGlobal("window", {
    location: { hostname, pathname: "/", origin: `https://${hostname}` },
    __WERENT__: { siteUrl: `https://${hostname}`, anteprima },
  });
  vi.stubGlobal("document", {
    referrer: "",
    createElement: () => ({}) as { src?: string },
    head: { appendChild: (el: { src?: string }) => finta.aggiunti.push(el.src ?? "") },
  });
  return finta;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("tag Google e anteprima", () => {
  it("anteprima (valore scritto dal server): niente tag", async () => {
    const finta = paginaFinta("anteprima.werentsrl.com", true);
    const { loadGoogleTag, tagSpentoNellAnteprima } = await import("./tracking");
    expect(tagSpentoNellAnteprima()).toBe(true);
    loadGoogleTag();
    expect(finta.aggiunti).toHaveLength(0);
  });

  it("indirizzo dell'anteprima anche senza il valore del server: niente tag", async () => {
    const finta = paginaFinta("anteprima.werentsrl.com", false);
    const { loadGoogleTag } = await import("./tracking");
    loadGoogleTag();
    expect(finta.aggiunti).toHaveLength(0);
  });

  it("sito vero: il tag si carica come prima", async () => {
    const finta = paginaFinta("www.werentsrl.com", false);
    const { loadGoogleTag, tagSpentoNellAnteprima } = await import("./tracking");
    expect(tagSpentoNellAnteprima()).toBe(false);
    loadGoogleTag();
    expect(finta.aggiunti).toHaveLength(1);
    expect(finta.aggiunti[0]).toMatch(/^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=/);
  });
});

describe("pulsante del banner premuto prima che il codice sia pronto", () => {
  const prova = async (scelta: string | null, dentro = true) => {
    const { SCRIPT_CONSENSO, sceltaAnticipata } = await import("./tracking");
    const finestra: Record<string, unknown> = {};
    const dati: Record<string, string> = {};
    let clic: (e: unknown) => void = () => {};
    vi.stubGlobal("window", finestra);
    const doc = { documentElement: { dataset: dati }, addEventListener: (_: string, f: typeof clic) => (clic = f) };
    new Function("window", "document", "localStorage", SCRIPT_CONSENSO)(finestra, doc, { getItem: () => null });
    if (scelta) clic({ target: { closest: () => (dentro ? { dataset: { scelta } } : null) } });
    return { anticipata: sceltaAnticipata(), nascosto: dati["consenso"] === "dato", seconda: sceltaAnticipata(), tag: "dataLayer" in finestra };
  };
  it("«Accetta» e «Solo necessari» trattati allo stesso modo; nessun tag; si legge una volta sola", async () => {
    expect(await prova("tutti")).toEqual({ anticipata: "tutti", nascosto: true, seconda: null, tag: false });
    expect(await prova("necessari")).toEqual({ anticipata: "necessari", nascosto: true, seconda: null, tag: false });
    expect(await prova("altro")).toEqual({ anticipata: "altro", nascosto: false, seconda: null, tag: false });
    expect(await prova("tutti", false)).toEqual({ anticipata: null, nascosto: false, seconda: null, tag: false });
    expect((await prova(null)).anticipata).toBeNull();
  });
});
