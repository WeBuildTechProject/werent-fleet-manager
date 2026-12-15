import { useEffect, useState } from "react";

import { useLingua } from "@/i18n/contesto";
import { ambienteSito } from "@/lib/ambiente";

/**
 * Riserva italiana per le pagine di prima, che non caricano i testi (gli stessi di src/i18n/sito/it.json: li confronta
 * src/i18n/i18n.test.ts). (audit del 15/12/2026) Prima si importava tutto il dizionario: 67 KB in ogni pagina del sito.
 */
export const TESTI_NASTRO = {
  "sito.anteprima.nastro": "Anteprima del nuovo sito",
  "sito.anteprima.accesso_come": "accesso come {nome}",
  "sito.anteprima.esci": "Esci",
} as const;

/**
 * Nastro in cima a ogni pagina, solo nell'anteprima (ANTEPRIMA=1): «Anteprima del nuovo sito — accesso come <nome>» e
 * «Esci» (decisione del responsabile del 14/12/2026). Il nome lo scrive il server nella pagina (src/lib/anteprima.ts)
 * e si mostra dopo l'avvio, così l'HTML del server e quello del browser restano uguali. Nelle pagine nuove è nella
 * lingua della pagina; in quelle di prima (solo italiano) il testo italiano.
 */
export function NastroAnteprima() {
  const { t } = useLingua();
  const [nome, setNome] = useState("");
  useEffect(() => {
    setNome(window.__WERENT__?.utente ?? "");
  }, []);
  if (!ambienteSito().anteprima) return null;
  const testo = (chiave: keyof typeof TESTI_NASTRO, valori?: Record<string, string>) =>
    t(chiave, valori) || TESTI_NASTRO[chiave].replace(/\{nome\}/g, valori?.["nome"] ?? "");
  return (
    <div className="nastro-prova" role="note">
      <span>
        {testo("sito.anteprima.nastro")}
        {nome ? ` — ${testo("sito.anteprima.accesso_come", { nome })}` : ""}
      </span>{" "}
      {/* Link normale (non del router): /__esci lo gestisce il Worker e toglie il cookie. */}
      <a href="/__esci" className="nastro-prova__esci">
        {testo("sito.anteprima.esci")}
      </a>
    </div>
  );
}
