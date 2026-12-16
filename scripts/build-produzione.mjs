// Compilazione del sito NUOVO per www.werentsrl.com (messa online decisa dal responsabile il 16/12/2026).
// La lancia deploy/pubblica-produzione.ps1 con `npm run build:produzione`. È la compilazione normale con due valori fissi,
// che vincono su quelli del file delle variabili:
// - VITE_PUBLIC_SITE_ONLY=true  tiene chiuse le pagine di prima dello staff e dell'area clienti (/auth ha una registrazione
//   aperta, /gestionale, /area-clienti). Le pagine nuove non lo leggono: prendono sempre tutto dal gestionale;
// - VITE_BOOKING_ENGINE=werent  motore del gestionale, mai l'iframe RentHub.
import { spawnSync } from "node:child_process";

const r = spawnSync("npm", ["run", "build"], {
  stdio: "inherit",
  shell: true, // su Windows npm è un file .cmd
  env: { ...process.env, VITE_PUBLIC_SITE_ONLY: "true", VITE_BOOKING_ENGINE: "werent" },
});
if (r.error) console.error("Compilazione non avviata:", r.error.message);
process.exit(r.status ?? 1);
