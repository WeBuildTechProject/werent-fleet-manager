// Identificativi pubblici di Google (Analytics, Ads) nella compilazione: devono essere quelli scritti nel repository, non
// altri arrivati da un file locale di variabili (16/12/2026, revisione della pubblicazione). Il file delle variabili non si
// apre mai: si confronta ciò che c'è nella compilazione con i valori di src/lib/tracking.tsx e src/lib/sito/conversione-ads.ts.
//   node scripts/controlla-id-pubblici.mjs [.output] [cartella del repository]
// Esce con 0 se tutto torna, 1 altrimenti (e dice quali identificativi non tornano, che sono comunque pubblici).
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const uscita = path.resolve(process.argv[2] ?? ".output");
const radice = path.resolve(process.argv[3] ?? ".");

const tracking = readFileSync(path.join(radice, "src/lib/tracking.tsx"), "utf8");
const conversione = readFileSync(path.join(radice, "src/lib/sito/conversione-ads.ts"), "utf8");
const costante = (testo, nome) => new RegExp(`const ${nome} = "([^"]+)"`).exec(testo)?.[1] ?? null;
const campo = (nome) => new RegExp(`\\b${nome}: (null|"[^"]*")`).exec(conversione.slice(conversione.indexOf("CONVERSIONE_ADS")))?.[1];
const ga = costante(tracking, "DEFAULT_GA4_ID");
const ads = costante(tracking, "DEFAULT_GOOGLE_ADS_ID");
const idConv = JSON.parse(campo("id") ?? "null");
const etichetta = JSON.parse(campo("etichetta") ?? "null");
if (!ga || !ads) {
  console.log("identificativi pubblici: valori attesi non trovati in src/lib/tracking.tsx");
  process.exit(1);
}
const attesiAds = new Set([ads, ...(idConv ? [idConv] : [])]);

/** Righe di codice dei file .js/.mjs/.html, senza le righe di commento (i commenti citano forme d'esempio). */
function* righe(dir) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) yield* righe(p);
    else if (/\.(m?js|html)$/.test(n))
      for (const r of readFileSync(p, "utf8").split("\n")) if (!/^\s*(\/\/|\/\*|\*)/.test(r)) yield [path.relative(uscita, p), r];
  }
}
const trovati = { ga: new Map(), ads: new Map() };
const nota = (m, id, f) => m.has(id) || m.set(id, f);
// (18/12/2026) Nella compilazione ID ed etichetta della conversione restano due stringhe separate («AW-…/etichetta» si
// compone nel browser): basta che ci sia l'etichetta, con il suo account tra gli AW- trovati.
let conEtichetta = false;
for (const [f, r] of righe(uscita)) {
  for (const x of r.matchAll(/\bG-[A-Z0-9]{8,12}\b/g)) nota(trovati.ga, x[0], f);
  for (const x of r.matchAll(/\bAW-\d{6,15}\b/g)) nota(trovati.ads, x[0], f);
  if (etichetta && r.includes(etichetta)) conEtichetta = true;
}
const problemi = [];
for (const [id, f] of trovati.ga) if (id !== ga) problemi.push(`Analytics ${id} (in ${f}) invece di ${ga}`);
for (const [id, f] of trovati.ads) if (!attesiAds.has(id)) problemi.push(`Google Ads ${id} (in ${f}) invece di ${[...attesiAds].join(" o ")}`);
if (!trovati.ga.has(ga)) problemi.push(`Analytics ${ga} assente dalla compilazione`);
if (!trovati.ads.has(ads)) problemi.push(`Google Ads ${ads} assente dalla compilazione`);
if (etichetta && idConv && !(conEtichetta && trovati.ads.has(idConv))) problemi.push(`conversione ${idConv}/${etichetta} assente dalla compilazione`);
if (problemi.length) {
  console.log(`identificativi pubblici DIVERSI dal repository: ${problemi.join("; ")}`);
  process.exit(1);
}
console.log(`identificativi pubblici: ${ga}, ${[...attesiAds].join(", ")}${etichetta ? ` (conversione ${idConv}/${etichetta})` : ""}, come nel repository`);
