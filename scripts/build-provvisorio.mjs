// Compilazione del sito «provvisorio» (motore RentHub, gestionale e area clienti nascosti): è la stessa di prima,
// cioè `VITE_PUBLIC_SITE_ONLY=true npm run build`, ma la variabile la imposta Node invece della riga di comando.
// Motivo (30/11/2026, decisione del responsabile): la forma «VARIABILE=valore comando» funziona solo nelle shell di
// Mac e Linux; da PowerShell e dal Prompt di Windows `npm run deploy:provisionale` si fermava subito.
// Non cambia nient'altro: stesse variabili già presenti nell'ambiente, stesso `npm run build`, stesso codice di uscita.
import { spawnSync } from "node:child_process";

const result = spawnSync("npm", ["run", "build"], {
  stdio: "inherit",
  // Su Windows npm è un file .cmd: serve la shell per avviarlo.
  shell: true,
  env: { ...process.env, VITE_PUBLIC_SITE_ONLY: "true" },
});

if (result.error) {
  console.error("Compilazione non avviata:", result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
