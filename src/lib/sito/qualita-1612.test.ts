/**
 * Controllo di qualità del 16/12/2026: prove mirate delle correzioni di comportamento e dei testi (rilievi 6-25).
 * Le regole pure (ricerca, orari, frasi del pagamento) hanno le loro prove in prenotazione.test.ts e aiuto.test.ts;
 * qui ciò che vive nei componenti si controlla sul sorgente, perché le prove girano senza browser.
 */
import fs from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { descrittoDa, fuocoSulPrimoErrore } from "@/components/sito/errore-campo";
import { CHIAVI_AREA, CHIAVI_PRENOTA, CHIAVI_RICHIESTA } from "@/i18n/gruppi";
import { CODICI_LINGUA } from "@/i18n/lingue";
import { chiaveChiesta } from "@/i18n/risolvi";

import { ANTEPRIMA_SCADUTA, erroreChiamata, riprovaLettura } from "./chiamate";
import { prossimoFuoco } from "./fuoco";
import { chiaveErrore } from "./prenotazione";

const radice = path.resolve(import.meta.dirname, "../..");
const leggi = (f: string) => fs.readFileSync(path.join(radice, f), "utf8");
const diz = Object.fromEntries(
  CODICI_LINGUA.map((l) => [l, JSON.parse(leggi(`i18n/sito/${l}.json`)) as Record<string, string>]),
) as Record<(typeof CODICI_LINGUA)[number], Record<string, string>>;
const PRENOTA = leggi("routes/{-$lang}/prenota.$passo.tsx");
const PRENOTAZIONE = leggi("routes/{-$lang}/prenotazione/$code.tsx");
const ESITO = leggi("routes/{-$lang}/prenotazione/esito.tsx");
const nelGruppo = (gruppo: readonly string[], k: string) => chiaveChiesta(k, gruppo);

describe("n. 6: niente messaggi tecnici del browser al cliente", () => {
  it("un'eccezione di rete diventa un codice senza messaggio; la risposta del gestionale resta com'è", () => {
    expect(erroreChiamata(new TypeError("Failed to fetch"))).toEqual({ code: "unreachable" });
    expect(erroreChiamata(new Error(ANTEPRIMA_SCADUTA))).toEqual({ code: ANTEPRIMA_SCADUTA });
    expect(erroreChiamata({ ok: false, code: "too_soon", message: "Serve preavviso" })).toEqual({ code: "too_soon", message: "Serve preavviso" });
    expect(erroreChiamata({ code: 5 })).toEqual({ code: "unreachable" });
    expect(erroreChiamata(null)).toEqual({ code: "unreachable" });
    expect(chiaveErrore("unreachable")).toBe("sito.errori.unreachable");
    expect(chiaveErrore(ANTEPRIMA_SCADUTA)).toBe("sito.errori.anteprima_scaduta");
  });
  it("le pagine non passano più err.message", () => {
    for (const f of [PRENOTA, PRENOTAZIONE, ESITO]) {
      expect(f).not.toMatch(/err instanceof Error \? err\.message/);
      expect(f).not.toMatch(/as \{ code\?: string; message\?: string \}/);
    }
  });
});

describe("link non valido: la risposta arriva subito (17/12/2026)", () => {
  it("risposta definitiva: nessun nuovo tentativo; rete, gestionale fermo e codici non previsti: come prima", () => {
    for (const code of ["not_found", "link_expired", "invalid"]) expect(riprovaLettura(3)(0, { ok: false, code, message: "x" }), code).toBe(false);
    expect(riprovaLettura(3)(0, new Error(ANTEPRIMA_SCADUTA))).toBe(false);
    for (const e of [new TypeError("Failed to fetch"), { code: "unreachable" }, { code: "error" }, { code: "internal" }, null])
      expect([0, 1, 2, 3].map((n) => riprovaLettura(3)(n, e))).toEqual([true, true, true, false]);
    expect([0, 1].map((n) => riprovaLettura(1)(n, new TypeError("Failed to fetch")))).toEqual([true, false]);
  });
  it("le pagine aperte da un link la usano; check-in e area cliente non riprovano mai da soli", () => {
    expect(PRENOTAZIONE).toContain("retry: riprovaLettura(3)");
    expect(ESITO).toContain("retry: riprovaLettura(1)");
    expect(leggi("components/sito/area.tsx")).toContain("LETTURA = { retry: 0,");
    expect(leggi("routes/{-$lang}/checkin/$code.tsx")).toMatch(/queryKey: chiave, queryFn: [^\n]*\.\.\.LETTURA/);
  });
});

describe("n. 7: annullo con la rete caduta", () => {
  it("try/catch/finally: bottoni riaccesi, messaggio e rilettura", () => {
    const annulla = PRENOTAZIONE.slice(PRENOTAZIONE.indexOf("const annulla = async"), PRENOTAZIONE.indexOf("return guscio(\n    <div style"));
    expect(annulla).toMatch(/try \{[\s\S]*annullaFn[\s\S]*\} catch \(e\) \{[\s\S]*erroreChiamata\(e\)[\s\S]*invalidateQueries[\s\S]*\} finally \{[\s\S]*setOccupato\(false\)/);
  });
});

describe("n. 8: ogni pagina d'errore ha una via d'uscita", () => {
  it("link senza gettone e link non valido portano a Gestisci; gli errori di lettura hanno «Riprova»", () => {
    expect(PRENOTAZIONE).toMatch(/gettone\.length < 10\)[\s\S]{0,300}percorso\("\/gestisci"\)/);
    expect(PRENOTAZIONE).toMatch(/sito\.esito\.riprova/);
    expect(ESITO).toMatch(/if \(!valido\)[\s\S]{0,400}percorso\("\/gestisci"\)/);
    expect(PRENOTA).toMatch(/window\.location\.reload\(\)[\s\S]{0,200}sito\.prenota\.riprova/);
    expect(PRENOTA).toMatch(/onRiprova=\{erroreQuote \?/);
    expect(leggi("components/sito/area.tsx")).toMatch(/export function NonRaggiungibile[\s\S]{0,600}sito\.prenota\.riprova/);
    expect(leggi("routes/{-$lang}/checkin/$code.tsx")).toMatch(/rileggi\(\)[\s\S]{0,120}sito\.prenota\.riprova/);
    // Il testo del bottone arriva alle pagine che lo usano.
    expect(nelGruppo(CHIAVI_AREA, "sito.prenota.riprova")).toBe(true);
  });
});

describe("n. 12 e 13: niente promesse non dimostrate", () => {
  it("volo: si chiede di avvisare, non si promette di saperlo", () => {
    expect(PRENOTA).not.toContain("paginaDati.se_il_volo_ritarda_lo");
    expect(PRENOTA).toContain("sito.prenota.volo_aiuto");
    for (const l of CODICI_LINGUA) expect(diz[l]["sito.prenota.volo_aiuto"], l).toBeTruthy();
    expect(diz.it["sito.prenota.volo_aiuto"]).toBe("Così la sede sa quando arrivi. Se il volo ritarda, avvisaci.");
  });
  it("account: niente «prenotare più in fretta»", () => {
    expect(diz.it["sito.registrati.sotto"]).not.toMatch(/fretta/);
    expect(diz.en["sito.registrati.sotto"]).not.toMatch(/faster|quick/i);
  });
});

describe("n. 14: errori collegati ai campi", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("aria-describedby con i soli identificativi presenti", () => {
    expect(descrittoDa("a-errore", false, undefined, "a-aiuto")).toBe("a-errore a-aiuto");
    expect(descrittoDa(false, null)).toBeUndefined();
  });
  it("fuoco sul primo campo segnato come sbagliato", () => {
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => f());
    const focus = vi.fn();
    const chiesto: string[] = [];
    fuocoSulPrimoErrore({
      querySelector: (s: string) => {
        chiesto.push(s);
        return { focus } as unknown as Element;
      },
    } as unknown as ParentNode);
    expect(chiesto).toEqual(['[aria-invalid="true"]']);
    expect(focus).toHaveBeenCalledOnce();
  });
  it("testi in 9 lingue e moduli collegati", () => {
    for (const l of CODICI_LINGUA)
      for (const k of ["sito.errori.campo_vuoto", "sito.errori.campo_email", "sito.errori.campo_spunta"]) expect(diz[l][k], `${l} ${k}`).toBeTruthy();
    expect(diz.it["sito.errori.campo_vuoto"]).toBe("Compila questo campo.");
    expect(nelGruppo(CHIAVI_RICHIESTA, "sito.errori.campo_vuoto")).toBe(true);
    for (const f of [
      "routes/{-$lang}/prenota.$passo.tsx",
      "components/sito/modulo-richiesta.tsx",
      "components/sito/cerca-prenotazione.tsx",
      "routes/{-$lang}/checkin/$code.tsx",
      "routes/{-$lang}/registrati.tsx",
      "routes/{-$lang}/accedi.tsx",
    ])
      expect(leggi(f), f).toMatch(/fuocoSulPrimoErrore\(e/);
  });
});

describe("n. 15: verifica antispam mancante", () => {
  it("avviso letto (role=alert) e «Controlla i campi» solo per un campo vero", () => {
    expect(PRENOTA).toMatch(/mostra\("turnstile"\) \? \(\s*<p className="campo__errore" role="alert">/);
    expect(PRENOTA).toMatch(/prova && campoSbagliato \?/);
    expect(PRENOTA).toMatch(/k !== "turnstile" && v/);
  });
});

describe("n. 16: fuoco nell'annullo e nel cambio date", () => {
  it("apertura = riquadro, chiusura = bottone, primo disegno = fermo", () => {
    expect(prossimoFuoco(null, false)).toBeNull();
    expect(prossimoFuoco(null, true)).toBeNull();
    expect(prossimoFuoco(false, true)).toBe("riquadro");
    expect(prossimoFuoco(true, false)).toBe("bottone");
    expect(prossimoFuoco(true, true)).toBeNull();
    expect(PRENOTAZIONE).toMatch(/useFuocoTra\(conferma, riquadroAnnulla, bottoneAnnulla\)/);
    expect(PRENOTAZIONE).toMatch(/ref=\{riquadroAnnulla\} tabIndex=\{-1\}/);
    expect(leggi("components/sito/cambio-date.tsx")).toMatch(/useFuocoTra\(aperto, modulo, bottone\)/);
  });
});

describe("n. 17 e 25: ricerca in corso annunciata, con «furgoni» per i furgoni", () => {
  it("regione di stato e testo per tipo", () => {
    const p = leggi("components/sito/percorso.tsx");
    expect(p).toMatch(/<p className="sr" role="status">/);
    expect(p).toMatch(/sito\.prenota\.caricamento_furgoni/);
    for (const l of CODICI_LINGUA) expect(diz[l]["sito.prenota.caricamento_furgoni"], l).toBeTruthy();
  });
});

describe("n. 18: contorno dei campi a 3:1", () => {
  it("niente più #c3cac6 sui campi", () => {
    expect(leggi("styles/sito-pagine.css")).not.toMatch(/border:[^;]*#c3cac6/i);
    expect(leggi("styles/sito-aiuto.css")).not.toMatch(/border:[^;]*#c3cac6/i);
  });
});

describe("16/12: frase sull'età staccata dai filtri", () => {
  it("ha il suo spazio sotto", () => {
    expect(leggi("styles/sito-pagine.css")).toMatch(/\.nota-eta \{[^}]*margin: 0 0 20px/);
  });
});

describe("16/12: scritte lunghe che non si tagliano", () => {
  it("i bottoni grandi vanno a capo a ogni larghezza (russo con l'importo a 390 px)", () => {
    expect(leggi("styles/sito.css")).toMatch(/\.btn--grande \{[^}]*white-space: normal/);
  });
  it("le date della barra del percorso vanno a capo invece di finire con «…»", () => {
    const css = leggi("styles/sito-pagine.css");
    const regola = /\.riass-ricerca span \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(regola).not.toMatch(/nowrap|ellipsis/);
  });
});

describe("16/12: avviso dei cookie raggiungibile con pochi Tab", () => {
  it("è il primo nell'ordine della pagina, dopo il salto al contenuto", () => {
    const g = leggi("routes/{-$lang}/route.tsx");
    expect(g.indexOf("<BannerCookie />")).toBeGreaterThan(g.indexOf('className="salta"'));
    expect(g.indexOf("<BannerCookie />")).toBeLessThan(g.indexOf("<Testata />"));
  });
});

describe("n. 19-21: stesse parole per le stesse cose (testi legali esclusi)", () => {
  const nonLegali = (l: keyof typeof diz) => Object.entries(diz[l]).filter(([k]) => !k.startsWith("sito.legale."));
  it("arabo: la cauzione è «الوديعة», l'assicurazione resta solo dove è assicurazione", () => {
    const conAssicurazione = nonLegali("ar").filter(([, v]) => v.includes("التأمين")).map(([k]) => k);
    expect(conAssicurazione).toEqual(["sito.aiuto_art.mensile-incluso.0"]);
    expect(diz.ar["sito.prenota.cauzione"]).toContain("الوديعة");
  });
  it("arabo: la riconsegna è «الإرجاع»", () => {
    expect(nonLegali("ar").filter(([, v]) => v.includes("التسليم")).map(([k]) => k)).toEqual([]);
  });
  it("spagnolo e portoghese: la sede è «oficina» e «agência»", () => {
    const parola = /(?<![{\p{L}])sedes?(?![}\p{L}])/iu;
    const ammesse = new Set(["sito.aziende.p1", "sito.contatti.sede_legale"]);
    for (const l of ["es", "pt"] as const)
      expect(nonLegali(l).filter(([k, v]) => parola.test(v) && !ammesse.has(k)).map(([k]) => k), l).toEqual([]);
    expect(diz.es["sito.vetrina.orari_t"]).toBe("Horario de la oficina");
    expect(diz.pt["sito.prenota.franchigia_in_sede"]).toBe("indicamos-lha na agência");
  });
});

describe("n. 22: titolo della home con le città", () => {
  it("chiave in 9 lingue, usata dalla home", () => {
    for (const l of CODICI_LINGUA) expect(diz[l]["sito.home.titolo"], l).toMatch(/Cagliari|Кальяри|كالياري|卡利亚里/);
    expect(leggi("routes/{-$lang}/index.tsx")).toMatch(/titolo: t\("sito\.home\.titolo"\)/);
  });
});

describe("gruppi di chiavi delle pagine toccate", () => {
  it("le frasi del centro aiuto usate nel percorso arrivano alla pagina", () => {
    for (const k of ["sito.aiuto_art.cancellazione.0", "sito.aiuto_art.cancellazione.1_senza", "sito.aiuto_art.carte.3", "sito.aiuto_art.eta.1", "sito.ricerca.chiusa.pickup", "sito.ricerca.fuori_orario"])
      expect(nelGruppo(CHIAVI_PRENOTA, k), k).toBe(true);
  });
});

describe("priorità bassa (n. 23-30)", () => {
  it("n. 23: «Mandami un nuovo codice» anche nel recupero password e nella registrazione", () => {
    const accedi = leggi("routes/{-$lang}/accedi.tsx");
    const recupero = accedi.slice(accedi.indexOf("function Recupero"));
    expect(recupero).toMatch(/rc\.manda\(email\)[\s\S]{0,120}sito\.accedi\.rimanda/);
    expect(recupero).toMatch(/\{rc\.ts\.riquadro\}[\s\S]*\{rc\.ts\.riquadro\}/);
    const registrati = leggi("routes/{-$lang}/registrati.tsx");
    expect(registrati).toMatch(/onClick=\{\(\) => void manda\(\)\}[\s\S]{0,80}sito\.accedi\.rimanda/);
  });
  it("n. 24: link incompleto, il motivo giusto (date mancanti, non la sede)", () => {
    expect(PRENOTA).toMatch(/const problema = controllaRicerca\(r, config, Date\.now\(\), romeToIso\) \?\? \(viaggio \? null/);
  });
  it("n. 25: titolo e sagome per i furgoni", () => {
    expect(PRENOTA).toMatch(/tipo === "furgone" \? t\("sito\.ricerca\.etichetta"\) : t\("sito\.prenota\.cerca_t"\)/);
    expect(PRENOTA).toMatch(/<Sagome tipo=\{tipo\} \/>/);
  });
  it("n. 26: niente foto di ripiego nella pagina della prenotazione", async () => {
    const { fotoCategoriaNota } = await import("./prenotazione");
    expect(fotoCategoriaNota("economy")).toBe("mese-panda");
    expect(fotoCategoriaNota("FURGONE_NUOVO")).toBeNull();
    expect(PRENOTAZIONE).not.toMatch(/isCommercial: false/);
  });
  it("n. 27: paesi da un elenco nel check-in", () => {
    const k = leggi("routes/{-$lang}/checkin/$code.tsx");
    expect(k).toMatch(/const paese = c === "licenseCountry" \|\| c === "residenceCountry";/);
    expect(k).toMatch(/\) : conElenco \? \(/);
    expect(k).toMatch(/paesi\(info\.locale\)/);
  });
  it("n. 28: francese, un nome solo per la cauzione fuori dai testi legali", () => {
    const fr = Object.entries(diz.fr).filter(([k]) => !k.startsWith("sito.legale."));
    expect(fr.filter(([, v]) => /\bcaution\b/i.test(v)).map(([k]) => k)).toEqual([]);
    expect(diz.fr["sito.prenota.cauzione"]).toBe("Dépôt de garantie (bloqué sur la carte à la prise en charge)");
  });
  it("n. 29: russo, «prima del ritiro» nel preavviso", () => {
    expect(diz.ru["sito.ricerca.preavviso"]).toContain("до получения");
    expect(diz.ru["sito.errori.too_soon"]).toContain("до получения");
  });
  it("n. 30: comune vero nei dati per Google", async () => {
    const { buildAutoRentalJsonLd } = await import("@/lib/seo");
    expect(buildAutoRentalJsonLd().map((x) => x.address.addressLocality)).toEqual(["Elmas", "Olbia", "Segrate"]);
  });
});

describe("percorso come il modello (18/12/2026): novità che vivono nei componenti", () => {
  const RICERCA = leggi("components/sito/ricerca.tsx");
  it("«Aggiunto: … in tutto»: zona sempre presente per i lettori di schermo, vuota solo mentre arriva un altro prezzo", () => {
    expect(PRENOTA).toMatch(/data-testid="extra-aggiunto" aria-live="polite">\s*\{n > 0 && inTutto\(x\.code\) != null \?/);
    expect(PRENOTA).toContain("righe={preventivo.isPlaceholderData ? undefined : preventivo.data?.quote.lines}");
    expect(PRENOTA).not.toContain("righe={preventivo.isFetching");
  });
  it("riga del riepilogo in cima e voci escluse della protezione in elenco", () => {
    expect(PRENOTA).toMatch(/data-testid="riepilogo-cima"\s+aria-busy=/);
    expect(PRENOTA).toContain('<span className="sr">{t("paginaExtra.riepilogo")}: </span>');
    expect(PRENOTA).toContain('className="elenco-spunte elenco-spunte--no" data-testid="prot-esclusi"');
  });
  it("età nella ricerca: la tendina sceglie per età minima e l'indirizzo dei passi tiene il numero", () => {
    expect(RICERCA).toContain("<option key={f.min} value={f.min}>");
    expect(RICERCA).toContain('value={fascia ? String(fascia.min) : ""}');
    expect(PRENOTA).toContain('typeof v === "number") q.set(k, String(v))');
    for (const l of CODICI_LINGUA) expect(diz[l]["sito.ricerca.eta_fascia"], l).toMatch(/\{min\}.*\{max\}/);
  });
});
