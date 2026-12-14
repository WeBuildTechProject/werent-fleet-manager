// Controllo dei testi delle 9 lingue (pacchetto P2, 14/12/2026). Uso: node scripts/controlla-lingue.mjs
// Confronta ogni lingua con l'italiano (src/i18n/it.json + src/i18n/sito/it.json) e segnala:
// - ERRORI (uscita 1): segnaposto {x} che l'italiano non ha (resterebbero scritti così nella pagina); testi del sito
//   (sito/*.json) mancanti; file non leggibili; chiavi dei gruppi del codice (src/i18n/gruppi.ts) che non esistono;
// - AVVISI: segnaposto dell'italiano che la traduzione non usa (manca un'informazione), chiavi mancanti rispetto
//   all'italiano (le lingue usano la riserva inglese → italiano), chiavi in più, testi uguali all'italiano.
//   Nei plurali una forma può non scrivere il numero (in arabo «يومان» = «due giorni»): non è un avviso.
// Mancanze attese, che non sono avvisi: termini.* (termini completi solo in italiano: nelle altre lingue la sintesi,
// fa fede il testo italiano), elenchi mesi/giorni (presi da Intl), forme plurali proprie di ogni lingua.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cartella = path.join(radice, "src", "i18n");
const LINGUE = ["it", "en", "de", "es", "fr", "pt", "ru", "ar", "zh"];
const ATTESE = [/^termini\./, /^(mesi|mesi_brevi|giorni_sett|giorni_sett_lunghi)$/];
const PLURALE = /^(plurale\..+)\.(zero|one|two|few|many|other)$/;

const errori = [];
const avvisi = [];

function leggi(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    errori.push(`${path.relative(radice, file)}: non leggibile (${e.message})`);
    return {};
  }
}
const segnaposto = (v) =>
  typeof v === "string"
    ? [...new Set([...v.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]))].sort().join(",")
    : "";
const base = (k) => PLURALE.exec(k)?.[1] ?? k;
/** Confronto dei segnaposto: in più = errore; in meno = avviso (tranne {n} nei plurali). */
function confronta(c, k, v, rif, plurale) {
  const a = new Set(segnaposto(v).split(",").filter(Boolean));
  const b = new Set(segnaposto(rif).split(",").filter(Boolean));
  const inPiu = [...a].filter((x) => !b.has(x));
  const inMeno = [...b].filter((x) => !a.has(x) && !(plurale && x === "n"));
  if (inPiu.length)
    errori.push(`${c}: segnaposto che l'italiano non ha in «${k}»: {${inPiu.join("}, {")}}`);
  if (inMeno.length) avvisi.push(`${c}: in «${k}» manca {${inMeno.join("}, {")}} dell'italiano`);
}

const it = leggi(path.join(cartella, "it.json"));
const itSito = leggi(path.join(cartella, "sito", "it.json"));
const basiIt = new Set(Object.keys(it).map(base));

for (const c of LINGUE) {
  const d = leggi(path.join(cartella, `${c}.json`));
  const s = leggi(path.join(cartella, "sito", `${c}.json`));
  // testi del sito: devono esserci tutti, in tutte le lingue
  for (const k of Object.keys(itSito)) {
    if (typeof s[k] !== "string" || !s[k]) errori.push(`${c}: testo del sito mancante «${k}»`);
    else confronta(c, k, s[k], itSito[k], false);
  }
  for (const k of Object.keys(s))
    if (!(k in itSito)) avvisi.push(`${c}: testo del sito in più «${k}»`);
  for (const k of Object.keys(d))
    if (k.startsWith("sito.")) errori.push(`${c}.json: la chiave «${k}» va in sito/${c}.json`);
  if (c === "it") continue;

  const basiL = new Set(Object.keys(d).map(base));
  const mancanti = [...basiIt].filter((b) => !basiL.has(b) && !ATTESE.some((r) => r.test(b)));
  const inPiu = [...basiL].filter((b) => !basiIt.has(b));
  if (mancanti.length)
    avvisi.push(
      `${c}: ${mancanti.length} chiavi mancanti (riserva inglese/italiano): ${mancanti.slice(0, 8).join(", ")}${mancanti.length > 8 ? "…" : ""}`,
    );
  if (inPiu.length)
    avvisi.push(`${c}: ${inPiu.length} chiavi in più: ${inPiu.slice(0, 8).join(", ")}`);

  let uguali = 0;
  for (const [k, v] of Object.entries(d)) {
    if (PLURALE.test(k)) {
      // plurali: i segnaposto si confrontano con la forma «other» italiana
      const rif = it[`${base(k)}.other`];
      if (rif !== undefined) confronta(c, k, v, rif, true);
      continue;
    }
    if (!(k in it)) continue;
    confronta(c, k, v, it[k], false);
    if (typeof v === "string" && v.length > 12 && v === it[k]) uguali++;
  }
  if (uguali)
    avvisi.push(
      `${c}: ${uguali} testi lunghi uguali all'italiano (forse non tradotti o nomi propri)`,
    );
}

// chiavi esatte dei gruppi usati dal codice: devono esistere in italiano
const gruppi = fs.readFileSync(path.join(cartella, "gruppi.ts"), "utf8");
const tutteIt = { ...it, ...itSito };
for (const m of gruppi.matchAll(/"([A-Za-z0-9_.-]+)"/g)) {
  const k = m[1];
  const prefisso = k.endsWith(".") || k.endsWith("_");
  const esiste = prefisso ? Object.keys(tutteIt).some((x) => x.startsWith(k)) : k in tutteIt;
  if (!esiste) errori.push(`gruppi.ts: «${k}» non esiste in italiano`);
}

for (const a of avvisi) console.log(`avviso  ${a}`);
for (const e of errori) console.log(`ERRORE  ${e}`);
console.log(
  `\n${LINGUE.length} lingue controllate: ${errori.length} errori, ${avvisi.length} avvisi.`,
);
process.exit(errori.length ? 1 : 0);
