// Foto del sito (pacchetti P3-P5, 14/12/2026). Le foto sono quelle della demo, create con IA, finché non ci sono quelle
// vere (decisione del responsabile del 14/12/2026). Questo script è l'elenco di quelle usate dal sito: le prende dalla
// cartella della demo, toglie i marchi reali riconoscibili (RITOCCHI) e crea le misure per il sito in public/img:
//   - foto larghe (testate delle pagine): <nome>-1920, <nome>-1280 e <nome>-tel, in WebP e AVIF;
//   - riquadri (tessere e schede): <nome>-800, in WebP e AVIF;
//   - auto in studio viste di fianco (schede del percorso): img/auto/<nome>-880 e -480, in WebP e AVIF.
// Uso: node scripts/immagini.mjs  [cartella della demo, predefinita ../WeRent-demo/WeRent-demo/sito/img/ai]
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
};

async function sorgente(nome) {
  const file = path.join(ORIGINE, `${nome}.webp`);
  if (!fs.existsSync(file)) throw new Error(`Manca la foto della demo: ${file}`);
  let buf = await sharp(file).toBuffer();
  for (const z of RITOCCHI[nome] ?? []) buf = await ritocca(buf, z);
  return buf;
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
async function scrivi(buf, dest, larghezza, altezza) {
  const base = () => {
    const s = sharp(buf);
    return altezza ? s.resize({ width: larghezza, height: altezza, fit: "cover", position: "attention" }) : s.resize({ width: larghezza, withoutEnlargement: true });
  };
  await base().webp({ quality: 78 }).toFile(`${dest}.webp`);
  await base().avif({ quality: 55, effort: 5 }).toFile(`${dest}.avif`);
  fatti.push(path.relative(radice, dest));
}

for (const [nome, [largo, tel]] of Object.entries(LARGHE)) {
  const l = await sorgente(largo);
  await scrivi(l, path.join(DEST, `${nome}-1920`), 1920);
  await scrivi(l, path.join(DEST, `${nome}-1280`), 1280);
  await scrivi(await sorgente(tel), path.join(DEST, `${nome}-tel`), 900);
}
for (const [nome, file] of Object.entries(RIQUADRI)) {
  await scrivi(await sorgente(file), path.join(DEST, `${nome}-800`), 800, 450);
}
for (const nome of AUTO) {
  const b = await sorgente(nome);
  await scrivi(b, path.join(DEST_AUTO, `${nome}-880`), 880);
  await scrivi(b, path.join(DEST_AUTO, `${nome}-480`), 480);
}
console.log(`Foto create (WebP e AVIF): ${fatti.length}\n${fatti.join("\n")}`);
