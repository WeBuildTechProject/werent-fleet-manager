import { beforeEach, describe, expect, it } from "vitest";

import {
  cancelloAnteprima,
  conUtenteNellaPagina,
  percorsoRitorno,
  rispostaRobots,
  SEGNO_ANTEPRIMA,
  svuotaMemoriaAnteprima,
} from "./anteprima";
import { estraiJwk, verificaGettone } from "./anteprima-gettone";

// Gestionale finto e dati inventati: chiavi Ed25519 generate qui, nessuna chiamata vera.
const API = "https://gestionale.prova.test";
const ENV = { ANTEPRIMA: "1", WERENT_API_URL: API, WERENT_API_KEY: "chiave-sito-finta" };
const ORA = 1_800_000_000;

function b64url(dati: Uint8Array | string): string {
  const byte = typeof dati === "string" ? new TextEncoder().encode(dati) : dati;
  let bin = "";
  for (const b of byte) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let chiavi: CryptoKeyPair;
let altre: CryptoKeyPair;
let jwkPubblica: JsonWebKey;

async function gettone(
  corpo: Record<string, unknown> = {},
  testa: object = { alg: "EdDSA", typ: "JWT" },
  privata?: CryptoKey,
) {
  const c = {
    aud: "anteprima",
    iss: API,
    sub: "u-7",
    name: "Ada Prova",
    exp: ORA + 8 * 3600,
    ...corpo,
  };
  const h = b64url(JSON.stringify(testa));
  const p = b64url(JSON.stringify(c));
  const s = new Uint8Array(
    await crypto.subtle.sign(
      { name: "Ed25519" },
      privata ?? chiavi.privateKey,
      new TextEncoder().encode(`${h}.${p}`),
    ),
  );
  return `${h}.${p}.${b64url(s)}`;
}

/** Gestionale finto: risponde a chiave, scambio e verifica; conta le chiamate. */
function gestionaleFinto(
  opz: { token?: string; attivo?: boolean | "errore"; chiave?: "ok" | "rotta" } = {},
) {
  const chiamate: {
    url: string;
    metodo: string;
    auth: string | null;
    token: string | null;
    corpo?: string;
  }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const h = new Headers(init?.headers);
    chiamate.push({
      url,
      metodo: init?.method ?? "GET",
      auth: h.get("authorization"),
      token: h.get("x-anteprima-token"),
      ...(init?.body ? { corpo: String(init.body) } : {}),
    });
    if (url === `${API}/api/public/anteprima/chiave`) {
      if (opz.chiave === "rotta") return new Response("no", { status: 500 });
      return Response.json({ keys: [{ ...jwkPubblica, kid: "k1" }] });
    }
    if (url === `${API}/api/public/anteprima/scambio`) {
      if (!opz.token) return Response.json({ error: "codice_non_valido" }, { status: 400 });
      return Response.json({ token: opz.token });
    }
    if (url === `${API}/api/public/anteprima/verifica`) {
      if (opz.attivo === "errore") throw new Error("rete");
      if (opz.attivo === false) return Response.json({ attivo: false }, { status: 403 });
      return Response.json({ attivo: true });
    }
    return new Response("?", { status: 404 });
  }) as typeof fetch;
  return { f, chiamate };
}

const req = (percorso: string, cookie?: string) =>
  new Request(
    `https://anteprima.werentsrl.com${percorso}`,
    cookie ? { headers: { cookie: `__Host-anteprima=${cookie}` } } : {},
  );

beforeEach(async () => {
  svuotaMemoriaAnteprima();
  chiavi ??= (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  altre ??= (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  jwkPubblica = await crypto.subtle.exportKey("jwk", chiavi.publicKey);
});

describe("gettone EdDSA del gestionale", () => {
  const attesi = { iss: API, ora: ORA };
  it("valido", async () => {
    expect(await verificaGettone(await gettone(), jwkPubblica, attesi)).toEqual({
      ok: true,
      sub: "u-7",
      nome: "Ada Prova",
      exp: ORA + 8 * 3600,
    });
  });
  it("scaduto, aud sbagliato, iss sbagliato", async () => {
    expect((await verificaGettone(await gettone({ exp: ORA - 1 }), jwkPubblica, attesi)).ok).toBe(
      false,
    );
    expect((await verificaGettone(await gettone({ aud: "altro" }), jwkPubblica, attesi)).ok).toBe(
      false,
    );
    expect(
      (await verificaGettone(await gettone({ iss: "https://altro.test" }), jwkPubblica, attesi)).ok,
    ).toBe(false);
  });
  it("firma di un'altra chiave, corpo cambiato, alg diverso", async () => {
    expect(
      await verificaGettone(await gettone({}, undefined, altre.privateKey), jwkPubblica, attesi),
    ).toEqual({ ok: false, motivo: "firma non valida" });
    const [h, , s] = (await gettone()).split(".");
    const falso = b64url(
      JSON.stringify({ aud: "anteprima", iss: API, sub: "admin", exp: ORA + 99 }),
    );
    expect((await verificaGettone(`${h}.${falso}.${s}`, jwkPubblica, attesi)).ok).toBe(false);
    expect(await verificaGettone(await gettone({}, { alg: "none" }), jwkPubblica, attesi)).toEqual({
      ok: false,
      motivo: "algoritmo non ammesso",
    });
  });
  it("chiave pubblica in più forme", () => {
    expect(estraiJwk(jwkPubblica)?.x).toBe(jwkPubblica.x);
    expect(estraiJwk({ jwk: jwkPubblica })?.x).toBe(jwkPubblica.x);
    expect(estraiJwk({ keys: [{ kty: "RSA" }, jwkPubblica] })?.x).toBe(jwkPubblica.x);
    expect(estraiJwk({ kty: "RSA" })).toBeNull();
  });
});

describe("percorso di ritorno", () => {
  it("solo percorsi del sito", () => {
    expect(percorsoRitorno("/en/contatti?x=1")).toBe("/en/contatti?x=1");
    expect(percorsoRitorno("//evil.test/x")).toBe("/");
    expect(percorsoRitorno("/\\evil.test")).toBe("/");
    expect(percorsoRitorno("https://evil.test")).toBe("/");
    expect(percorsoRitorno(null)).toBe("/");
  });
});

describe("cancello dell'anteprima", () => {
  it("senza ANTEPRIMA non fa niente (comportamento di oggi)", async () => {
    const { f, chiamate } = gestionaleFinto();
    expect(
      await cancelloAnteprima(req("/"), { ...ENV, ANTEPRIMA: undefined }, { fetch: f, ora: ORA }),
    ).toEqual({ tipo: "libero" });
    expect(chiamate).toHaveLength(0);
  });

  it("senza cookie: 302 all'accesso del gestionale con il percorso, noindex, nessun contenuto", async () => {
    const { f } = gestionaleFinto();
    const e = await cancelloAnteprima(req("/en/contatti?a=1"), ENV, { fetch: f, ora: ORA });
    expect(e.tipo).toBe("risposta");
    if (e.tipo !== "risposta") return;
    expect(e.risposta.status).toBe(302);
    expect(e.risposta.headers.get("location")).toBe(
      `${API}/anteprima-accesso?ritorno=%2Fen%2Fcontatti%3Fa%3D1`,
    );
    expect(e.risposta.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await e.risposta.text()).toBe("");
  });

  it("senza chiave API o indirizzo del gestionale: 403 anteprima-riservata", async () => {
    for (const env of [{ ANTEPRIMA: "1" }, { ...ENV, WERENT_API_KEY: "" }]) {
      const e = await cancelloAnteprima(req("/"), env, { ora: ORA });
      if (e.tipo !== "risposta") throw new Error("atteso 403");
      expect(e.risposta.status).toBe(403);
      const t = await e.risposta.text();
      expect(t).toContain(SEGNO_ANTEPRIMA);
      expect(t).toContain("Anteprima riservata allo staff WeRent");
    }
  });

  it("/__accesso: scambia il codice con la chiave API, mette il cookie e torna al percorso", async () => {
    const tok = await gettone();
    const { f, chiamate } = gestionaleFinto({ token: tok });
    const e = await cancelloAnteprima(req("/__accesso?codice=abc123&ritorno=%2Far"), ENV, {
      fetch: f,
      ora: ORA,
    });
    if (e.tipo !== "risposta") throw new Error("atteso 302");
    expect(e.risposta.status).toBe(302);
    expect(e.risposta.headers.get("location")).toBe("/ar");
    const cookie = e.risposta.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`__Host-anteprima=${tok}`);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).toMatch(/Max-Age=28800/);
    const scambio = chiamate.find((c) => c.url.endsWith("/scambio"))!;
    expect(scambio.metodo).toBe("POST");
    expect(scambio.auth).toBe("Bearer chiave-sito-finta");
    expect(JSON.parse(scambio.corpo!)).toEqual({ codice: "abc123" });
  });

  it("/__accesso con ritorno esterno torna alla home; codice non valido: 403", async () => {
    const { f } = gestionaleFinto({ token: await gettone() });
    const e = await cancelloAnteprima(req("/__accesso?codice=abc&ritorno=%2F%2Fevil.test"), ENV, {
      fetch: f,
      ora: ORA,
    });
    if (e.tipo !== "risposta") throw new Error();
    expect(e.risposta.headers.get("location")).toBe("/");
    const { f: f2 } = gestionaleFinto();
    const e2 = await cancelloAnteprima(req("/__accesso?codice=sbagliato"), ENV, {
      fetch: f2,
      ora: ORA,
    });
    if (e2.tipo !== "risposta") throw new Error();
    expect(e2.risposta.status).toBe(403);
  });

  it("cookie valido: entra; verifica col gestionale al più ogni 15 minuti", async () => {
    const tok = await gettone();
    const { f, chiamate } = gestionaleFinto({ attivo: true });
    expect(await cancelloAnteprima(req("/", tok), ENV, { fetch: f, ora: ORA })).toEqual({
      tipo: "entra",
      nome: "Ada Prova",
    });
    await cancelloAnteprima(req("/en", tok), ENV, { fetch: f, ora: ORA + 600 });
    const verifiche = () => chiamate.filter((c) => c.url.endsWith("/verifica"));
    expect(verifiche()).toHaveLength(1);
    expect(verifiche()[0]!.token).toBe(tok);
    expect(verifiche()[0]!.auth).toBe("Bearer chiave-sito-finta");
    await cancelloAnteprima(req("/", tok), ENV, { fetch: f, ora: ORA + 15 * 60 });
    expect(verifiche()).toHaveLength(2);
    // chiave pubblica: letta all'inizio e di nuovo dopo 10 minuti (non a ogni richiesta)
    expect(chiamate.filter((c) => c.url.endsWith("/chiave"))).toHaveLength(2);
  });

  it("utente non più attivo: via il cookie e 302 all'accesso", async () => {
    const { f } = gestionaleFinto({ attivo: false });
    const e = await cancelloAnteprima(req("/", await gettone()), ENV, { fetch: f, ora: ORA });
    if (e.tipo !== "risposta") throw new Error();
    expect(e.risposta.status).toBe(302);
    expect(e.risposta.headers.get("location")).toContain("/anteprima-accesso?ritorno=%2F");
    expect(e.risposta.headers.get("set-cookie")).toMatch(/Max-Age=0/);
  });

  it("gettone scaduto o falso: via il cookie e 302 all'accesso", async () => {
    const { f } = gestionaleFinto();
    for (const tok of [
      await gettone({ exp: ORA - 5 }),
      await gettone({}, undefined, altre.privateKey),
      "a.b.c",
    ]) {
      const e = await cancelloAnteprima(req("/", tok), ENV, { fetch: f, ora: ORA });
      if (e.tipo !== "risposta") throw new Error();
      expect(e.risposta.status).toBe(302);
      expect(e.risposta.headers.get("set-cookie")).toMatch(/Max-Age=0/);
    }
  });

  it("gestionale non raggiungibile o chiave pubblica non leggibile: 403", async () => {
    const tok = await gettone();
    const { f } = gestionaleFinto({ attivo: "errore" });
    const e = await cancelloAnteprima(req("/", tok), ENV, { fetch: f, ora: ORA });
    if (e.tipo !== "risposta") throw new Error();
    expect(e.risposta.status).toBe(403);
    svuotaMemoriaAnteprima();
    const { f: f2 } = gestionaleFinto({ chiave: "rotta" });
    const e2 = await cancelloAnteprima(req("/", tok), ENV, { fetch: f2, ora: ORA });
    if (e2.tipo !== "risposta") throw new Error();
    expect(e2.risposta.status).toBe(403);
    expect(await e2.risposta.text()).toContain(SEGNO_ANTEPRIMA);
  });

  it("/__esci toglie il cookie", async () => {
    const e = await cancelloAnteprima(req("/__esci"), ENV, { ora: ORA });
    if (e.tipo !== "risposta") throw new Error();
    expect(e.risposta.headers.get("set-cookie")).toMatch(/__Host-anteprima=;.*Max-Age=0/);
  });

  it("nome nel nastro, senza HTML", () => {
    expect(conUtenteNellaPagina('<script>window.__WERENT__={"a":1}</script>', "<b>Ada</b>")).toBe(
      '<script>window.__WERENT__={"utente":"\\u003cb>Ada\\u003c/b>","a":1}</script>',
    );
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
