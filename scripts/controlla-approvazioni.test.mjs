import { describe, expect, it } from "vitest";

import { APPROVATI_IL } from "../src/lib/sito/approvazioni.ts";
import { mancanti } from "./controlla-approvazioni.mjs";

const TUTTI = Object.keys(APPROVATI_IL);
const per = (d) => Object.fromEntries(TUTTI.map((k) => [k, d]));
const m = (tutti, p = per(null)) => mancanti({ tutti, per: p }, "2026-12-16");

describe("fermo sui testi da approvare", () => {
  it("senza date mancano tutti; con la data unica o con tutte le righe nessuno", () => {
    expect(m(null)).toEqual(TUTTI);
    expect(m("2026-12-16")).toEqual([]);
    expect(m(null, per("2026-12-15"))).toEqual([]);
  });
  it("ne basta uno senza data; date inventate o future non valgono", () => {
    expect(m(null, { ...per("2026-12-15"), cookie: null })).toEqual(["cookie"]);
    for (const d of ["2026-02-31", "2026-12-17", "sì", ""]) expect(m(d)).toEqual(TUTTI);
  });
});
