import { beforeEach, describe, expect, it } from "vitest";

import {
  elencoAud,
  svuotaCacheAccess,
  teamValido,
  verificaGettoneAccess,
  type ChiaviAccess,
} from "./access-jwt";
import { cancelloAnteprima, rispostaRobots, SEGNO_ANTEPRIMA } from "./anteprima";

// Dati di prova inventati: team «prova», chiave RSA generata qui.
const TEAM = "prova";
const ISS = "https://prova.cloudflareaccess.com";
const AUD = "aud-di-prova-123";
const ORA = 1_800_000_000;

function b64url(dati: Uint8Array | string): string {
  const byte = typeof dati === "string" ? new TextEncoder().encode(dati) : dati;
  let bin = "";
  for (const b of byte) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function coppia() {
  return crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
}

async function firma(privata: CryptoKey, testa: object, corpo: object): Promise<string> {
  const h = b64url(JSON.stringify(testa));
  const p = b64url(JSON.stringify(corpo));
  const s = new Uint8Array(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privata, new TextEncoder().encode(`${h}.${p}`)),
  );
  return `${h}.${p}.${b64url(s)}`;
}

let chiavi: CryptoKeyPair;
let altra: CryptoKeyPair;
let certificati: ChiaviAccess;
let letture: string[];
const prendiChiavi = async (indirizzo: string) => {
  letture.push(indirizzo);
  return certificati;
};

const corpoBuono = () => ({
  iss: ISS,
  aud: [AUD],
  exp: ORA + 600,
  iat: ORA - 10,
  email: "persona@example.com",
});

beforeEach(async () => {
  svuotaCacheAccess();
  letture = [];
  chiavi ??= await coppia();
  altra ??= await coppia();
  const jwk = await crypto.subtle.exportKey("jwk", chiavi.publicKey);
  certificati = { keys: [{ ...jwk, kid: "k1", alg: "RS256", use: "sig" } as JsonWebKey] };
});

describe("verificaGettoneAccess", () => {
  const opz = () => ({ team: TEAM, aud: [AUD], ora: ORA, prendiChiavi });

  it("accetta un gettone valido e legge i certificati dall'indirizzo del team", async () => {
    const g = await firma(chiavi.privateKey, { alg: "RS256", kid: "k1" }, corpoBuono());
    expect(await verificaGettoneAccess(g, opz())).toEqual({
      ok: true,
      email: "persona@example.com",
    });
    expect(letture).toEqual([`${ISS}/cdn-cgi/access/certs`]);
  });

  it("tiene i certificati in memoria", async () => {
    const g = await firma(chiavi.privateKey, { alg: "RS256", kid: "k1" }, corpoBuono());
    await verificaGettoneAccess(g, opz());
    await verificaGettoneAccess(g, opz());
    expect(letture).toHaveLength(1);
  });

  it("rifiuta un gettone scaduto", async () => {
    const g = await firma(
      chiavi.privateKey,
      { alg: "RS256", kid: "k1" },
      { ...corpoBuono(), exp: ORA - 1 },
    );
    expect(await verificaGettoneAccess(g, opz())).toEqual({ ok: false, motivo: "gettone scaduto" });
  });

  it("rifiuta un gettone senza scadenza", async () => {
    const { exp: _e, ...senza } = corpoBuono();
    const g = await firma(chiavi.privateKey, { alg: "RS256", kid: "k1" }, senza);
    expect((await verificaGettoneAccess(g, opz())).ok).toBe(false);
  });

  it("rifiuta la firma di un'altra chiave con lo stesso kid", async () => {
    const g = await firma(altra.privateKey, { alg: "RS256", kid: "k1" }, corpoBuono());
    expect(await verificaGettoneAccess(g, opz())).toEqual({
      ok: false,
      motivo: "firma non valida",
    });
  });

  it("rifiuta un corpo cambiato dopo la firma", async () => {
    const g = await firma(chiavi.privateKey, { alg: "RS256", kid: "k1" }, corpoBuono());
    const [h, , s] = g.split(".");
    const falso = b64url(JSON.stringify({ ...corpoBuono(), email: "altra@example.com" }));
    expect((await verificaGettoneAccess(`${h}.${falso}.${s}`, opz())).ok).toBe(false);
  });

  it("rifiuta un emittente sbagliato", async () => {
    const g = await firma(
      chiavi.privateKey,
      { alg: "RS256", kid: "k1" },
      { ...corpoBuono(), iss: "https://altro.cloudflareaccess.com" },
    );
    expect(await verificaGettoneAccess(g, opz())).toEqual({
      ok: false,
      motivo: "emittente sbagliato",
    });
  });

  it("rifiuta un aud sbagliato, accetta aud come stringa", async () => {
    const sbagliato = await firma(
      chiavi.privateKey,
      { alg: "RS256", kid: "k1" },
      { ...corpoBuono(), aud: ["altro"] },
    );
    expect(await verificaGettoneAccess(sbagliato, opz())).toEqual({
      ok: false,
      motivo: "aud non ammesso",
    });
    const stringa = await firma(
      chiavi.privateKey,
      { alg: "RS256", kid: "k1" },
      { ...corpoBuono(), aud: AUD },
    );
    expect((await verificaGettoneAccess(stringa, opz())).ok).toBe(true);
  });

  it("senza ACCESS_AUD non controlla aud", async () => {
    const g = await firma(
      chiavi.privateKey,
      { alg: "RS256", kid: "k1" },
      { ...corpoBuono(), aud: ["qualsiasi"] },
    );
    expect((await verificaGettoneAccess(g, { ...opz(), aud: [] })).ok).toBe(true);
  });

  it("rifiuta alg diversi da RS256 (anche «none»)", async () => {
    const g = await firma(chiavi.privateKey, { alg: "HS256", kid: "k1" }, corpoBuono());
    expect(await verificaGettoneAccess(g, opz())).toEqual({
      ok: false,
      motivo: "algoritmo non ammesso",
    });
    const none = `${b64url(JSON.stringify({ alg: "none", kid: "k1" }))}.${b64url(JSON.stringify(corpoBuono()))}.x`;
    expect((await verificaGettoneAccess(none, opz())).ok).toBe(false);
  });

  it("rifiuta un kid sconosciuto e rilegge i certificati al massimo una volta", async () => {
    const g = await firma(chiavi.privateKey, { alg: "RS256", kid: "k9" }, corpoBuono());
    await verificaGettoneAccess(g, opz());
    expect(await verificaGettoneAccess(g, opz())).toEqual({
      ok: false,
      motivo: "chiave sconosciuta",
    });
    expect(letture).toHaveLength(1);
  });

  it("rifiuta gettone mancante, malformato e team non valido", async () => {
    expect((await verificaGettoneAccess(null, opz())).ok).toBe(false);
    expect((await verificaGettoneAccess("a.b", opz())).ok).toBe(false);
    expect((await verificaGettoneAccess("a.b.c", opz())).ok).toBe(false);
    const g = await firma(chiavi.privateKey, { alg: "RS256", kid: "k1" }, corpoBuono());
    expect(await verificaGettoneAccess(g, { ...opz(), team: "" })).toEqual({
      ok: false,
      motivo: "team di Access non impostato o non valido",
    });
    expect((await verificaGettoneAccess(g, { ...opz(), team: "evil.com/x" })).ok).toBe(false);
  });

  it("certificati non raggiungibili: rifiuta", async () => {
    const g = await firma(chiavi.privateKey, { alg: "RS256", kid: "k1" }, corpoBuono());
    const rotto = async () => {
      throw new Error("rete");
    };
    expect(await verificaGettoneAccess(g, { ...opz(), prendiChiavi: rotto })).toEqual({
      ok: false,
      motivo: "certificati di Access non raggiungibili",
    });
  });
});

describe("aiuti", () => {
  it("teamValido ed elencoAud", () => {
    expect(teamValido("werent")).toBe(true);
    expect(teamValido("we-rent-2")).toBe(true);
    expect(teamValido("-x")).toBe(false);
    expect(teamValido("a.b")).toBe(false);
    expect(elencoAud(" a , b,,")).toEqual(["a", "b"]);
    expect(elencoAud(undefined)).toEqual([]);
  });
});

describe("cancelloAnteprima", () => {
  const richiesta = (gettone?: string) =>
    new Request(
      "https://anteprima.werentsrl.com/",
      gettone ? { headers: { "cf-access-jwt-assertion": gettone } } : {},
    );
  const prove = { ora: ORA, prendiChiavi };

  it("senza ANTEPRIMA non fa niente (comportamento di oggi)", async () => {
    expect(await cancelloAnteprima(richiesta(), {}, prove)).toBeNull();
    expect(await cancelloAnteprima(richiesta(), { ANTEPRIMA: "0" }, prove)).toBeNull();
  });

  it("con ANTEPRIMA e senza gettone: 403 con il segno e noindex", async () => {
    const r = await cancelloAnteprima(richiesta(), { ANTEPRIMA: "1", ACCESS_TEAM: TEAM }, prove);
    expect(r?.status).toBe(403);
    expect(r?.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    const testo = await r!.text();
    expect(testo).toContain(SEGNO_ANTEPRIMA);
    expect(testo).toContain("Anteprima riservata allo staff WeRent");
  });

  it("con ANTEPRIMA ma senza ACCESS_TEAM resta chiusa anche con un gettone valido", async () => {
    const g = await firma(chiavi.privateKey, { alg: "RS256", kid: "k1" }, corpoBuono());
    const r = await cancelloAnteprima(richiesta(g), { ANTEPRIMA: "1" }, prove);
    expect(r?.status).toBe(403);
  });

  it("con gettone valido lascia passare; controlla ACCESS_AUD", async () => {
    const g = await firma(chiavi.privateKey, { alg: "RS256", kid: "k1" }, corpoBuono());
    expect(
      await cancelloAnteprima(
        richiesta(g),
        { ANTEPRIMA: "1", ACCESS_TEAM: TEAM, ACCESS_AUD: AUD },
        prove,
      ),
    ).toBeNull();
    const r = await cancelloAnteprima(
      richiesta(g),
      { ANTEPRIMA: "1", ACCESS_TEAM: TEAM, ACCESS_AUD: "altro" },
      prove,
    );
    expect(r?.status).toBe(403);
  });
});

describe("robots.txt", () => {
  it("sito vero: stesso testo di prima, con la sitemap di www", async () => {
    const r = rispostaRobots({});
    const t = await r.text();
    expect(t).toContain("Disallow: /gestionale");
    expect(t).toContain("Sitemap: https://www.werentsrl.com/sitemap.xml");
    expect(r.headers.get("x-robots-tag")).toBeNull();
  });
  it("anteprima: chiude tutto", async () => {
    const r = rispostaRobots({ ANTEPRIMA: "1" });
    expect(await r.text()).toBe("User-agent: *\nDisallow: /\n");
    expect(r.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });
});
