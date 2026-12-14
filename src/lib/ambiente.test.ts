import { describe, expect, it } from "vitest";

import { ambienteSito, normalizzaSiteUrl } from "./ambiente";

describe("SITE_URL dall'ambiente", () => {
  it("ripiego su www senza variabile o con valori non validi", () => {
    expect(normalizzaSiteUrl(undefined)).toBe("https://www.werentsrl.com");
    expect(normalizzaSiteUrl("non un indirizzo")).toBe("https://www.werentsrl.com");
    expect(normalizzaSiteUrl("http://esempio.it")).toBe("https://www.werentsrl.com");
    expect(normalizzaSiteUrl("javascript:alert(1)")).toBe("https://www.werentsrl.com");
  });
  it("tiene solo origine, senza barra finale", () => {
    expect(normalizzaSiteUrl("https://anteprima.werentsrl.com/")).toBe(
      "https://anteprima.werentsrl.com",
    );
    expect(normalizzaSiteUrl("http://localhost:3000/x")).toBe("http://localhost:3000");
  });
  it("legge le variabili del Worker", () => {
    expect(ambienteSito({ SITE_URL: "https://anteprima.werentsrl.com", ANTEPRIMA: "1" })).toEqual({
      siteUrl: "https://anteprima.werentsrl.com",
      anteprima: true,
    });
    expect(ambienteSito({})).toEqual({ siteUrl: "https://www.werentsrl.com", anteprima: false });
  });
});
