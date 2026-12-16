// Fermo prima della pubblicazione: i testi legali scritti nel sito devono essere approvati dal responsabile
// (src/lib/sito/approvazioni.ts). Lo lancia deploy/pubblica-produzione.ps1. Non c'è un'opzione per saltarlo: si approva
// scrivendo la data in quel file, solo quando il responsabile lo dice. Esce con 0 se sono tutti approvati, altrimenti 1.
import path from "node:path";
import { pathToFileURL } from "node:url";

import { APPROVATI_IL, daApprovare } from "../src/lib/sito/approvazioni.ts";

/** Testi ancora da approvare; una data scritta male o futura non vale. */
export function mancanti(approvazioni, oggi = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date())) {
  const valida = (d) => {
    const g = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(g.getTime()) && g.toISOString().slice(0, 10) === d && d <= oggi ? d : null;
  };
  const a = approvazioni && {
    tutti: valida(approvazioni.tutti),
    per: Object.fromEntries(Object.entries(approvazioni.per).map(([k, d]) => [k, valida(d)])),
  };
  return daApprovare(Object.keys(APPROVATI_IL), undefined, a);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { TUTTI_APPROVATI_IL } = await import("../src/lib/sito/approvazioni.ts");
  const m = mancanti({ tutti: TUTTI_APPROVATI_IL, per: APPROVATI_IL });
  console.log(m.length ? `TESTI DA APPROVARE: ${m.join(", ")}` : "TESTI APPROVATI.");
  process.exit(m.length ? 1 : 0);
}
