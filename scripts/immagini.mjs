// Varianti delle foto del sito (pacchetto P3, 14/12/2026): per ogni foto «<nome>-1920.webp» in public/img/ai crea la
// larghezza intermedia «<nome>-1280.webp» e le versioni AVIF (1920, 1280 e «-tel»), più leggere a parità di qualità.
// Uso: node scripts/immagini.mjs  (si lancia a mano quando si aggiunge una foto; i file creati si committano).
// Usa «sharp», già presente tra i pacchetti installati (arriva con gli strumenti di Cloudflare): nessuna dipendenza nuova.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const cartella = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "img", "ai");
const fatti = [];
for (const file of fs.readdirSync(cartella)) {
  const m = /^(.+)-1920\.webp$/.exec(file);
  if (!m) continue;
  const nome = m[1];
  const sorgente = path.join(cartella, file);
  const crea = async (dest, fn) => {
    const p = path.join(cartella, dest);
    if (fs.existsSync(p)) return;
    await fn(sharp(sorgente)).toFile(p);
    fatti.push(dest);
  };
  await crea(`${nome}-1280.webp`, (s) => s.resize({ width: 1280 }).webp({ quality: 78 }));
  await crea(`${nome}-1920.avif`, (s) => s.avif({ quality: 55, effort: 6 }));
  await crea(`${nome}-1280.avif`, (s) => s.resize({ width: 1280 }).avif({ quality: 55, effort: 6 }));
  const tel = path.join(cartella, `${nome}-tel.webp`);
  if (fs.existsSync(tel) && !fs.existsSync(path.join(cartella, `${nome}-tel.avif`))) {
    await sharp(tel).avif({ quality: 55, effort: 6 }).toFile(path.join(cartella, `${nome}-tel.avif`));
    fatti.push(`${nome}-tel.avif`);
  }
}
console.log(fatti.length ? `Create: ${fatti.join(", ")}` : "Niente da creare.");
