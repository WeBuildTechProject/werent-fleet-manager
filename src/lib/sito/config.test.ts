/** Prenotazioni online accese o spente, come le decide il gestionale (revisione del 16/12/2026). */
import { describe, expect, it } from "vitest";

import type { WConfig } from "@/lib/werent-booking.functions";

import { prenotabileOnline } from "./config";

const config = (onlineBooking?: WConfig["rules"]["onlineBooking"], siteTest = false) => ({ siteTest, rules: { onlineBooking } }) as unknown as WConfig;

describe("prenotabileOnline", () => {
  it.each([
    [true, true, "live", true],
    [true, false, "live", false],
    [false, true, "live", false],
    [false, false, "live", false],
    [true, false, "test", true],
    [false, false, "test", false],
  ] as const)("prenotazioni %s, pagamenti veri %s, Stripe %s: %s", (enabled, live, mode, atteso) => {
    expect(prenotabileOnline(config({ enabled, live, mode }))).toBe(atteso);
    // L'anteprima non dipende dagli interruttori del sito vero.
    expect(prenotabileOnline(config({ enabled, live, mode }, true))).toBe(true);
  });

  it("senza catalogo no; gestionale che non dice lo stato: come prima, sì", () => {
    expect(prenotabileOnline(null)).toBe(false);
    expect(prenotabileOnline(config())).toBe(true);
  });
});
