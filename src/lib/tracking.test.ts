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
