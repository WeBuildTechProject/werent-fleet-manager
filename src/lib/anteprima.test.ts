import { beforeEach, describe, expect, it } from "vitest";

import {
  COLLEGAMENTO_FILE_ANTEPRIMA,
  anteprimaPerRichiesta,
  cancelloAnteprima,
  conUtenteNellaPagina,
  fileStaticiAnteprima,
  percorsoDiFile,
  percorsoRitorno,
  rispostaRobots,
  SEGNO_ANTEPRIMA,
  svuotaMemoriaAnteprima,
} from "./anteprima";
import { chiavePerKid, estraiChiavi, kidDelGettone, verificaGettone } from "./anteprima-gettone";

// Gestionale finto e dati inventati: chiavi Ed25519 generate qui, nessuna chiamata vera. Contratti: API-SITO §3ter.
const API = "https://gestionale.prova.test";
const V1 = `${API}/api/public/v1/anteprima`;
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
  testa: object = { alg: "EdDSA", typ: "JWT", kid: "k1" },
  privata?: CryptoKey,
) {
  const c = {
    aud: "anteprima",
    iss: API,
    sub: "u-7",
    name: "Ada Prova",
    iat: ORA,
    exp: ORA + 8 * 3600,
    jti: "00000000-0000-4000-8000-000000000001",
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
  opz: {
    token?: string;
    ritorno?: string;
    attivo?: boolean | "errore";
    chiave?: "ok" | "rotta" | "nuova";
  } = {},
) {
  const chiamate: {
    url: string;
    metodo: string;
    auth: string | null;
    ip: string | null;
    visitatore: string | null;
    corpo?: string;
  }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const h = new Headers(init?.headers);
    chiamate.push({
      url,
      metodo: init?.method ?? "GET",
      auth: h.get("authorization"),
      ip: h.get("cf-connecting-ip"),
      visitatore: h.get("x-werent-visitor"),
      ...(init?.body ? { corpo: String(init.body) } : {}),
    });
    if (url === `${V1}/chiave`) {
      if (opz.chiave === "rotta") return new Response("no", { status: 500 });
      const chiave = { kty: "OKP", crv: "Ed25519", x: jwkPubblica.x, alg: "EdDSA", use: "sig" };
      // «nuova»: il gestionale ha cambiato chiave (kid k2) dopo la prima lettura.
      const kid = opz.chiave === "nuova" && chiamate.filter((c) => c.url === url).length > 1 ? "k2" : "k1";
      return Response.json({ keys: [{ ...chiave, kid }] });
    }
    if (url === `${V1}/scambio`) {
      if (!opz.token)
        return Response.json({ error: "codice_non_valido", message: "Codice non valido" }, { status: 400 });
      return Response.json({
        gettone: opz.token,
        scadenza: new Date((ORA + 8 * 3600) * 1000).toISOString(),
        ritorno: opz.ritorno ?? "/ar",
        utente: { id: "u-7", nome: "Ada Prova" },
      });
    }
    if (url.startsWith(`${V1}/verifica?`)) {
      if (opz.attivo === "errore") throw new Error("rete");
      return Response.json({ attivo: opz.attivo !== false });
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
  // (revisione del 14/12/2026, punto basso) Gettoni «del futuro»: iat oltre 60 secondi, nbf non ancora valido.
  it("iat nel futuro (oltre 60 s) o mancante, nbf non ancora valido: rifiutati; entro la tolleranza: accettati", async () => {
    const v = async (corpo: Record<string, unknown>) =>
      verificaGettone(await gettone(corpo), jwkPubblica, attesi);
    expect(await v({ iat: ORA + 61 })).toEqual({ ok: false, motivo: "gettone emesso nel futuro" });
    expect((await v({ iat: ORA + 60 })).ok).toBe(true);
    expect(await v({ iat: undefined })).toEqual({ ok: false, motivo: "gettone emesso nel futuro" });
    expect(await v({ iat: "adesso" })).toEqual({ ok: false, motivo: "gettone emesso nel futuro" });
    expect(await v({ nbf: ORA + 61 })).toEqual({ ok: false, motivo: "gettone non ancora valido" });
    expect(await v({ nbf: "dopo" })).toEqual({ ok: false, motivo: "gettone non ancora valido" });
    expect((await v({ nbf: ORA + 30 })).ok).toBe(true);
    expect((await v({ nbf: ORA - 10 })).ok).toBe(true);
  });
  it("typ diverso da JWT: rifiutato", async () => {
    expect(
      await verificaGettone(await gettone({}, { alg: "EdDSA", typ: "altro" }), jwkPubblica, attesi),
    ).toEqual({ ok: false, motivo: "tipo non ammesso" });
  });
  it("JWK Set del gestionale: chiave scelta per kid", async () => {
    const k1 = { kty: "OKP", crv: "Ed25519", x: jwkPubblica.x, kid: "k1", alg: "EdDSA", use: "sig" };
    const chiavi = estraiChiavi({ keys: [{ kty: "RSA", kid: "r" }, k1, { ...k1, kid: "k9", use: "enc" }] });
    expect(chiavi.map((k) => k.kid)).toEqual(["k1"]);
    expect(chiavePerKid(chiavi, "k1")?.x).toBe(jwkPubblica.x);
    expect(chiavePerKid(chiavi, "k2")).toBeNull();
    expect(estraiChiavi(jwkPubblica)).toEqual([]);
    expect(kidDelGettone(await gettone())).toBe("k1");
    expect(kidDelGettone("a.b.c")).toBeNull();
  });
});

describe("percorso di ritorno", () => {
  it("solo percorsi del sito", () => {
    expect(percorsoRitorno("/en/contatti?x=1")).toBe("/en/contatti?x=1");
    expect(percorsoRitorno("//evil.test/x")).toBe("/");
    expect(percorsoRitorno("/\\evil.test")).toBe("/");
    expect(percorsoRitorno("https://evil.test")).toBe("/");
    expect(percorsoRitorno(null)).toBe("/");
    expect(percorsoRitorno("/a b")).toBe("/");
    expect(percorsoRitorno(`/${"x".repeat(1000)}`)).toBe("/");
  });
});

describe("cancello dell'anteprima", () => {
  it("senza ANTEPRIMA, sul sito vero, non fa niente (comportamento di oggi)", async () => {
    const { f, chiamate } = gestionaleFinto();
    const www = new Request("https://www.werentsrl.com/");
    expect(
      await cancelloAnteprima(www, { ...ENV, ANTEPRIMA: undefined }, { fetch: f, ora: ORA }),
    ).toEqual({ tipo: "libero" });
    expect(chiamate).toHaveLength(0);
  });

  // (revisione del 14/12/2026, punto basso) L'indirizzo dell'anteprima accende il cancello anche senza ANTEPRIMA=1.
  it("indirizzo dell'anteprima senza ANTEPRIMA: cancello acceso lo stesso (302 o 403, mai libero)", async () => {
    const { f } = gestionaleFinto();
    const e = await cancelloAnteprima(req("/llms.txt"), { ...ENV, ANTEPRIMA: undefined }, { fetch: f, ora: ORA });
    expect(e.tipo).toBe("risposta");
    if (e.tipo !== "risposta") return;
    expect(e.risposta.status).toBe(302);
    expect(e.risposta.headers.get("location")).toBe(`${API}/anteprima-accesso?ritorno=%2Fllms.txt`);
    const senzaChiave = await cancelloAnteprima(req("/"), { WERENT_API_URL: API }, { fetch: f, ora: ORA });
    expect(senzaChiave.tipo === "risposta" && senzaChiave.risposta.status).toBe(403);
    expect(anteprimaPerRichiesta(req("/"), {})).toBe(true);
    expect(anteprimaPerRichiesta(new Request("https://www.werentsrl.com/"), {})).toBe(false);
    expect(anteprimaPerRichiesta(new Request("https://www.werentsrl.com/"), { ANTEPRIMA: "1" })).toBe(true);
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

  it("/__accesso: scambia il codice con la chiave API, mette il cookie e torna al ritorno della risposta", async () => {
    const tok = await gettone();
    const { f, chiamate } = gestionaleFinto({ token: tok, ritorno: "/ar" });
    const richiesta = new Request("https://anteprima.werentsrl.com/__accesso?codice=abc123&ritorno=%2Fen", {
      headers: { "cf-connecting-ip": "203.0.113.9" },
    });
    const e = await cancelloAnteprima(richiesta, ENV, { fetch: f, ora: ORA });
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
    expect(e.risposta.headers.get("referrer-policy")).toBe("no-referrer");
    expect(e.risposta.headers.get("cache-control")).toBe("no-store");
    const scambio = chiamate.find((c) => c.url === `${V1}/scambio`)!;
    expect(scambio.metodo).toBe("POST");
    expect(scambio.ip).toBe("203.0.113.9");
    // (gestionale 1.0.258) Anche in X-Werent-Visitor, in tutte le chiamate (chiave pubblica compresa).
    expect(scambio.visitatore).toBe("203.0.113.9");
    for (const c of chiamate) expect(c.visitatore).toBe("203.0.113.9");
    expect(scambio.auth).toBe("Bearer chiave-sito-finta");
    expect(JSON.parse(scambio.corpo!)).toEqual({ codice: "abc123" });
  });

  it("/__accesso con ritorno esterno torna alla home; codice non valido: «Accesso non riuscito»", async () => {
    const { f } = gestionaleFinto({ token: await gettone(), ritorno: "//evil.test" });
    const e = await cancelloAnteprima(req("/__accesso?codice=abc&ritorno=%2Fen"), ENV, {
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
    expect(e2.risposta.status).toBe(400);
    expect(e2.risposta.headers.get("referrer-policy")).toBe("no-referrer");
    const testo = await e2.risposta.text();
    expect(testo).toContain("Accesso non riuscito");
    expect(testo).toContain(`${API}/anteprima-accesso?ritorno=%2F`);
    expect(testo).not.toContain("sbagliato");
  });

  it("cookie valido: entra; verifica col gestionale al più ogni 15 minuti", async () => {
    const tok = await gettone();
    const { f, chiamate } = gestionaleFinto({ attivo: true });
    expect(await cancelloAnteprima(req("/", tok), ENV, { fetch: f, ora: ORA })).toEqual({
      tipo: "entra",
      nome: "Ada Prova",
    });
    await cancelloAnteprima(req("/en", tok), ENV, { fetch: f, ora: ORA + 600 });
    const verifiche = () => chiamate.filter((c) => c.url.startsWith(`${V1}/verifica`));
    expect(verifiche()).toHaveLength(1);
    expect(verifiche()[0]!.url).toBe(`${V1}/verifica?utente=u-7`);
    expect(verifiche()[0]!.auth).toBe("Bearer chiave-sito-finta");
    await cancelloAnteprima(req("/", tok), ENV, { fetch: f, ora: ORA + 15 * 60 });
    expect(verifiche()).toHaveLength(2);
    // chiave pubblica: letta all'inizio e di nuovo dopo 10 minuti (non a ogni richiesta)
    expect(chiamate.filter((c) => c.url.endsWith("/chiave"))).toHaveLength(2);
  });

  it("verifica col gestionale: X-Werent-Visitor solo da CF-Connecting-IP, mai da X-Forwarded-For", async () => {
    const tok = await gettone();
    const { f, chiamate } = gestionaleFinto({ attivo: true });
    const con = (h: Record<string, string>) =>
      new Request("https://anteprima.werentsrl.com/", { headers: { cookie: `__Host-anteprima=${tok}`, ...h } });
    await cancelloAnteprima(con({ "cf-connecting-ip": "2001:db8::7", "x-forwarded-for": "9.9.9.9" }), ENV, {
      fetch: f,
      ora: ORA,
    });
    expect(chiamate.length).toBeGreaterThan(0);
    for (const c of chiamate) expect([c.visitatore, c.ip]).toEqual(["2001:db8::7", "2001:db8::7"]);
    svuotaMemoriaAnteprima();
    chiamate.length = 0;
    await cancelloAnteprima(con({ "x-forwarded-for": "9.9.9.9" }), ENV, { fetch: f, ora: ORA });
    expect(chiamate.length).toBeGreaterThan(0);
    for (const c of chiamate) expect([c.visitatore, c.ip]).toEqual([null, null]);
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

  it("kid nuovo del gestionale: chiavi rilette; kid sconosciuto: di nuovo all'accesso", async () => {
    const { f, chiamate } = gestionaleFinto({ chiave: "nuova" });
    expect((await cancelloAnteprima(req("/", await gettone()), ENV, { fetch: f, ora: ORA })).tipo).toBe("entra");
    const nuovo = await gettone({}, { alg: "EdDSA", typ: "JWT", kid: "k2" });
    expect(
      (await cancelloAnteprima(req("/", nuovo), ENV, { fetch: f, ora: ORA + 120 })).tipo,
    ).toBe("entra");
    expect(chiamate.filter((c) => c.url === `${V1}/chiave`)).toHaveLength(2);
    const ignoto = await gettone({}, { alg: "EdDSA", typ: "JWT", kid: "k9" });
    const e = await cancelloAnteprima(req("/", ignoto), ENV, { fetch: f, ora: ORA + 130 });
    if (e.tipo !== "risposta") throw new Error();
    expect(e.risposta.status).toBe(302);
    // entro un minuto dall'ultima lettura un kid ignoto non fa rileggere (niente raffiche verso il gestionale)
    expect(chiamate.filter((c) => c.url === `${V1}/chiave`)).toHaveLength(2);
  });

  it("gestionale che non risponde alla verifica: si chiude (di nuovo all'accesso); chiave illeggibile: 403", async () => {
    const tok = await gettone();
    const { f } = gestionaleFinto({ attivo: "errore" });
    const e = await cancelloAnteprima(req("/", tok), ENV, { fetch: f, ora: ORA });
    if (e.tipo !== "risposta") throw new Error();
    expect(e.risposta.status).toBe(302);
    expect(e.risposta.headers.get("location")).toContain("/anteprima-accesso?ritorno=%2F");
    expect(await e.risposta.text()).toBe("");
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
  it("indirizzo dell'anteprima senza ANTEPRIMA: chiude tutto lo stesso", async () => {
    const r = rispostaRobots({}, req("/robots.txt"));
    expect(await r.text()).toBe("User-agent: *\nDisallow: /\n");
  });
});

describe("file statici dell'anteprima", () => {
  it("solo percorsi con estensione cercati tra i file", () => {
    for (const p of ["/llms.txt", "/img/ai/foto.avif", "/assets/x-1a2B.js", "/font/inter-latin.woff2", "/favicon.ico"])
      expect(percorsoDiFile(p)).toBe(true);
    for (const p of ["/", "/furgoni", "/en/sedi/cag", "/prenota/auto", "/img/"]) expect(percorsoDiFile(p)).toBe(false);
  });
  it("collegamento ASSETS_ANTEPRIMA da env, dalla richiesta (nitro) o da globalThis.__env__; ASSETS non vale", () => {
    const servizio = { fetch: async () => new Response("x") };
    const r = req("/llms.txt");
    expect(fileStaticiAnteprima(r, { [COLLEGAMENTO_FILE_ANTEPRIMA]: servizio })).toBe(servizio);
    expect(fileStaticiAnteprima(r, { ASSETS: servizio })).toBeNull();
    const conRuntime = Object.assign(req("/llms.txt"), {
      runtime: { cloudflare: { env: { [COLLEGAMENTO_FILE_ANTEPRIMA]: servizio } } },
    });
    expect(fileStaticiAnteprima(conRuntime, undefined)).toBe(servizio);
    const g = globalThis as { __env__?: unknown };
    g.__env__ = { [COLLEGAMENTO_FILE_ANTEPRIMA]: servizio };
    try {
      expect(fileStaticiAnteprima(r, undefined)).toBe(servizio);
    } finally {
      delete g.__env__;
    }
  });
});
