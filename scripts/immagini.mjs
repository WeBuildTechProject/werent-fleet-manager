// Foto del sito (pacchetti P3-P5, 14/12/2026). Le foto sono quelle della demo, create con IA, finché non ci sono quelle
// vere (decisione del responsabile del 14/12/2026). Questo script è l'elenco di quelle usate dal sito: le prende dalla
// cartella della demo, toglie i marchi reali riconoscibili (RITOCCHI) e crea le misure per il sito in public/img:
//   - foto larghe (testate delle pagine): <nome>-1920, <nome>-1280 e <nome>-tel, in WebP e AVIF;
//   - riquadri (tessere e schede): <nome>-800, in WebP e AVIF;
//   - auto in studio viste di fianco (schede del percorso): img/auto/<nome>-880 e -480, in WebP e AVIF.
// Uso: node scripts/immagini.mjs  [cartella della demo, predefinita ../WeRent-demo/WeRent-demo/sito/img/ai]
// (notte del 15/12/2026) SOLO=nome1,nome2 crea soltanto quelle foto: le altre restano com'erano.
// I file creati si committano. «sharp» arriva già con gli strumenti di Cloudflare: nessuna dipendenza nuova.
//
// Controllo dei marchi (14/12/2026, a vista su ogni foto alla misura in cui la usa il sito):
//   - studio-suv: logo sulla calandra ben leggibile → sfumato e scurito qui sotto (largo e telefono);
//   - auto in studio (mese-*): viste di fianco, i loghi sui cerchi e le scritte sui paraurti sono di pochi pixel alla
//     misura delle schede; esclusa «mese-grandepanda» (nome del modello in grande sulla portiera);
//   - scartate perché il frontale con il logo è in primo piano: sede-cagliari, sede-olbia, sede-milano, srv-pagamento,
//     srv-flotta, auto-bmw-x5, aziende-tremezzi, furgone-ducato, mensile-auto-furgone-riquadro, partner-hotel-riquadro,
//     app-telefono-riquadro (al loro posto foto senza frontali: luoghi, persone, furgoni visti da dietro).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGINE = path.resolve(radice, process.argv[2] ?? "../WeRent-demo/WeRent-demo/sito/img/ai");
const DEST = path.join(radice, "public", "img", "ai");
const DEST_AUTO = path.join(radice, "public", "img", "auto");
fs.mkdirSync(DEST, { recursive: true });
fs.mkdirSync(DEST_AUTO, { recursive: true });

/** Foto larghe: nome sul sito → file della demo (largo e telefono). */
const LARGHE = {
  "studio-suv": ["studio-suv-1920", "studio-suv-tel"],
  "furgone-cantiere": ["furgone-cantiere-1920", "furgone-cantiere-tel"],
  "mensile-crossover": ["mensile-crossover-1920", "mensile-crossover-tel"],
  "az-lounge": ["az-lounge2-1920", "az-lounge2-tel"],
  "contatti-banco": ["contatti-banco-1920", "contatti-banco-tel"],
  "sardegna-costa": ["sardegna-costa-1920", "sardegna-costa-tel"],
  "cs-aeroporto": ["cs-aeroporto-2560", "cs-aeroporto-tel"],
  "milano-business": ["milano-business-1920", "milano-business-tel"],
  "cs-tunnel": ["cs-tunnel-2560", "cs-tunnel-tel"],
  "lv-banco": ["lv-banco-2560", "lv-banco-tel"],
  "pt-studio": ["pt-studio-2560", "pt-studio-tel"],
  "checkin-telefono": ["checkin-telefono-1920", "checkin-telefono-tel"],
  // Testate portate dalla demo la notte del 15/12/2026 (nessun marchio leggibile alla misura in cui si usano)
  "accedi-tech": ["accedi-tech-1920", "accedi-tech-tel"],
  "aiuto-banco": ["aiuto-banco-1920", "aiuto-banco-tel"],
  "gestisci-citta": ["gestisci-citta-1920", "gestisci-citta-tel"],
  "guida-cancellazione": ["guida-cancellazione-1920", "guida-cancellazione-tel"],
  "guida-cauzione": ["guida-cauzione-1920", "guida-cauzione-tel"],
  "guida-danni": ["guida-danni-1920", "guida-danni-tel"],
  "area-viaggi": ["area-viaggi-1920", "area-viaggi-tel"],
  "area-dati": ["area-dati-1920", "area-dati-tel"],
  "area-fatture": ["area-fatture-1920", "area-fatture-tel"],
  "area-costa": ["area-ricerca-1920", "area-ricerca-1920"],
  // Della foto dell'hotel si usa solo la metà senza il frontale dell'auto (RITAGLI).
  "partner-villa": ["partner-hotel-1920", "partner-hotel-1920"],
};

/** Riquadri: nome sul sito → file della demo (tagliati a 16:9). */
const RIQUADRI = {
  "az-lounge": "az-lounge2-1920",
  "mensile-crossover": "mensile-crossover-riquadro",
  "pt-studio": "pt-studio-2560",
  "pt-hotel": "pt-hotel-tel",
  "first-chiave": "first-chiave-riquadro",
  "checkin-telefono": "checkin-telefono-1920",
  "furgone-trasloco": "furgone-trasloco-riquadro",
  "furgone-consegne": "furgone-consegne-riquadro",
  "furgone-eventi": "furgone-eventi-riquadro",
  "furgone-cantiere": "furgone-cantiere-riquadro",
  "aiuto-banco": "aiuto-banco-1920",
  "lv-banco": "lv-banco-2560",
  "contatti-banco": "contatti-banco-1920",
  "cs-garage": "cs-garage-2560",
  "checkin-cliente": "checkin-cliente-riquadro",
  "guida-cancellazione": "guida-cancellazione-1920",
  "guida-cauzione": "guida-cauzione-1920",
  "guida-danni": "guida-danni-1920",
  "az-trasferte": "area-altri-business-riquadro",
  "az-mezzo-furgone": "az-mezzo-ducato-1000",
  "az-mezzo-minibus": "az-mezzo-spacetourer-1000",
  "pt-host": "pt-host-tel",
  "pt-agenzia": "pt-agenzia-tel",
  "pt-officina": "pt-officina-tel",
  "pt-eventi": "pt-eventi-tel",
  "cs-aeroporto": "cs-aeroporto-2560",
  "partner-villa": "partner-hotel-1920",
};

/** Parte della foto da usare, in frazioni della larghezza e dell'altezza (prima di ogni altra misura). */
const RITAGLI = {
  "partner-villa": { x: 0, y: 0.14, w: 0.585, h: 0.66 },
};

/** Auto in studio viste di fianco (una per categoria del gestionale, vedi src/lib/sito/prenotazione.ts). */
const AUTO = [
  "mese-panda",
  "mese-aygo",
  "mese-c3",
  "mese-junior",
  "mese-avenger",
  "mese-x4",
  "mese-spacetourer",
  "mese-ducato",
  "mese-cassone",
];

/** Zone da ritoccare, in pixel del file della demo: il marchio sparisce sotto una macchia scura sfumata. */
const RITOCCHI = {
  "studio-suv-1920": [{ x: 770, y: 660, w: 136, h: 48 }],
  "studio-suv-tel": [{ x: 174, y: 400, w: 126, h: 42 }],
  "checkin-cliente-riquadro": [{ x: 640, y: 318, w: 22, h: 20 }],
};

const SOLO = process.env.SOLO ? new Set(process.env.SOLO.split(",")) : null;
const voluta = (nome) => !SOLO || SOLO.has(nome);

async function sorgente(nome, foto) {
  const file = path.join(ORIGINE, `${nome}.webp`);
  if (!fs.existsSync(file)) throw new Error(`Manca la foto della demo: ${file}`);
  let buf = await sharp(file).toBuffer();
  for (const z of RITOCCHI[nome] ?? []) buf = await ritocca(buf, z);
  const r = RITAGLI[foto];
  if (!r) return buf;
  const { width: W, height: H } = await sharp(buf).metadata();
  return sharp(buf).extract({ left: Math.round(W * r.x), top: Math.round(H * r.y), width: Math.round(W * r.w), height: Math.round(H * r.h) }).toBuffer();
}

async function ritocca(buf, z) {
  const m = Math.round(Math.min(z.w, z.h) * 0.35);
  const r = { left: Math.max(0, z.x - m), top: Math.max(0, z.y - m), width: z.w + 2 * m, height: z.h + 2 * m };
  const pezzo = await sharp(buf).extract(r).blur(Math.max(4, z.h / 5)).modulate({ brightness: 0.5 }).toBuffer();
  const maschera = Buffer.from(
    `<svg width="${r.width}" height="${r.height}"><defs><radialGradient id="g"><stop offset="0.62" stop-color="#fff"/>` +
      `<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>` +
      `<ellipse cx="${r.width / 2}" cy="${r.height / 2}" rx="${r.width / 2}" ry="${r.height / 2}" fill="url(#g)"/></svg>`,
  );
  const sfumato = await sharp(pezzo).ensureAlpha().composite([{ input: maschera, blend: "dest-in" }]).png().toBuffer();
  return sharp(buf).composite([{ input: sfumato, left: r.left, top: r.top }]).toBuffer();
}

const fatti = [];
/** (15/12/2026) Testate sul telefono: qualità più bassa, a vista uguale (confrontate affiancate), un terzo di peso in meno. */
const QUALITA_TEL = 42;
async function scrivi(buf, dest, larghezza, altezza, qualita = 55) {
  const base = () => {
    const s = sharp(buf);
    return altezza ? s.resize({ width: larghezza, height: altezza, fit: "cover", position: "attention" }) : s.resize({ width: larghezza, withoutEnlargement: true });
  };
  await base().webp({ quality: 78 }).toFile(`${dest}.webp`);
  await base().avif({ quality: qualita, effort: 5 }).toFile(`${dest}.avif`);
  fatti.push(path.relative(radice, dest));
}

for (const [nome, [largo, tel]] of Object.entries(LARGHE)) {
  if (!voluta(nome)) continue;
  const l = await sorgente(largo, nome);
  await scrivi(l, path.join(DEST, `${nome}-1920`), 1920);
  await scrivi(l, path.join(DEST, `${nome}-1280`), 1280);
  await scrivi(await sorgente(tel, nome), path.join(DEST, `${nome}-tel`), 900, undefined, QUALITA_TEL);
}
for (const [nome, file] of Object.entries(RIQUADRI)) {
  if (!voluta(nome)) continue;
  await scrivi(await sorgente(file, nome), path.join(DEST, `${nome}-800`), 800, 450);
}
for (const nome of AUTO) {
  if (!voluta(nome)) continue;
  const b = await sorgente(nome);
  await scrivi(b, path.join(DEST_AUTO, `${nome}-880`), 880);
  await scrivi(b, path.join(DEST_AUTO, `${nome}-480`), 480);
}
console.log(`Foto create (WebP e AVIF): ${fatti.length}\n${fatti.join("\n")}`);
