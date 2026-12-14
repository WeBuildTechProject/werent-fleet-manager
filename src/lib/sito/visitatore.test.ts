import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// werentApi gira solo nel server: qui si sostituiscono il «solo server» di TanStack e la lettura della richiesta.
const ipFinto = vi.hoisted(() => ({ valore: null as string | null }));
vi.mock("@tanstack/react-start", () => ({ createServerOnlyFn: <T>(f: T) => f }));
vi.mock("@/lib/antispam.server", () => ({ clientIp: () => ipFinto.valore }));

import { werentApi } from "@/lib/werent-api.server";

import { intestazioniVisitatore } from "./visitatore";

describe("indirizzo del visitatore verso il gestionale (API-SITO §3quater, gestionale 1.0.258)", () => {
  it("IPv4 e IPv6: X-Werent-Visitor e CF-Connecting-IP con lo stesso indirizzo", () => {
    expect(intestazioniVisitatore("203.0.113.7")).toEqual({
      "cf-connecting-ip": "203.0.113.7",
      "x-werent-visitor": "203.0.113.7",
    });
    expect(intestazioniVisitatore(" 2001:db8::7 ")["x-werent-visitor"]).toBe("2001:db8::7");
  });

  it("senza indirizzo, «locale» dello sviluppo, elenchi o testo strano: nessuna intestazione", () => {
    for (const v of [null, undefined, "", "locale", "1.2.3.4, 5.6.7.8", "1.2.3.4\r\nx: y", "a".repeat(60)])
      expect(intestazioniVisitatore(v)).toEqual({});
  });

  describe("werentApi", () => {
    const chiamate: Headers[] = [];
    beforeEach(() => {
      chiamate.length = 0;
      vi.stubEnv("WERENT_API_URL", "https://gestionale.prova.test");
      vi.stubEnv("WERENT_API_KEY", "wr_chiave-finta");
      vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
        chiamate.push(new Headers(init.headers));
        return Response.json({ ok: true });
      });
    });
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
      ipFinto.valore = null;
    });

    it("manda X-Werent-Visitor con l'indirizzo di CF-Connecting-IP, e tiene CF-Connecting-IP", async () => {
      ipFinto.valore = "198.51.100.23";
      await werentApi("POST", "/richieste", { kind: "contatto" });
      await werentApi("GET", "/member/me", undefined, { "x-member-token": "t" });
      expect(chiamate).toHaveLength(2);
      for (const h of chiamate) {
        expect(h.get("x-werent-visitor")).toBe("198.51.100.23");
        expect(h.get("cf-connecting-ip")).toBe("198.51.100.23");
        expect(h.get("authorization")).toBe("Bearer wr_chiave-finta");
      }
    });

    it("senza indirizzo del visitatore non manda né l'una né l'altra", async () => {
      await werentApi("GET", "/config");
      expect(chiamate[0]!.has("x-werent-visitor")).toBe(false);
      expect(chiamate[0]!.has("cf-connecting-ip")).toBe(false);
    });
  });
});
