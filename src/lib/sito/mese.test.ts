import { describe, expect, it } from "vitest";

import { giorniDelMese, spostaMese } from "./mese";

describe("mesi del calendario", () => {
  it("passa da un anno all'altro", () => {
    expect(spostaMese("2026-12", 1)).toBe("2027-01");
    expect(spostaMese("2027-01", -1)).toBe("2026-12");
  });
  it("giorni e spazi vuoti giusti, con la settimana che parte da lunedì o da domenica", () => {
    // Il 1° dicembre 2026 è un martedì.
    expect(giorniDelMese("2026-12", "it-IT", 1)).toMatchObject({ vuoti: 1 });
    expect(giorniDelMese("2026-12", "it-IT", 7)).toMatchObject({ vuoti: 2 });
    expect(giorniDelMese("2028-02", "it-IT", 1).giorni).toHaveLength(29);
    expect(giorniDelMese("2026-12", "it-IT", 1).nome).toBe("dicembre 2026");
  });
});
