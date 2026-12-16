// (revisione del 15/12/2026) Tono formale in tedesco («Sie») e in portoghese («você» sottinteso): l'area cliente e il
// check-in davano del tu, il resto del sito no. Le parole cercate sono solo quelle che non hanno un altro senso.
import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, it } from "vitest";

const parole = (elenco: string) => new RegExp(`(^|[^\\p{L}-])(${elenco})(?!\\p{L})`, "iu");
const DEL_TU = {
  de: parole(
    "du|dir|dich|dein|deine[mnrs]?|prüfe|versuche es|fordere|kontaktiere|erledige|bringe?|gib|lies|sieh|wähle|melde|speichere|bereite",
  ),
  pt: parole(
    "tu|ti|contigo|teus?|tuas?|tens|podes|queres|quiseres|pedires|precisas|usas|encontras|assinas|insere|escreve|escreve-nos|diz-nos|contacta-nos|tenta|recarrega|\\p{L}+-te",
  ),
};

it.each(["de", "pt"] as const)("%s: nessun testo dà del tu", (lingua) => {
  for (const f of [`${lingua}.json`, `sito/${lingua}.json`]) {
    const d = JSON.parse(readFileSync(path.join(import.meta.dirname, f), "utf8")) as Record<string, unknown>;
    const trovati = Object.entries(d)
      .filter(([, v]) => DEL_TU[lingua].test(Array.isArray(v) ? v.join(" ") : String(v)))
      .map(([k, v]) => `${k}: ${String(v).slice(0, 90)}`);
    expect(trovati, f).toEqual([]);
  }
});
