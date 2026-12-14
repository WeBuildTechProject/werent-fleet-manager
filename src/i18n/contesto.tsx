/**
 * Lingua della pagina per i componenti React: `useLingua()` dà `t()`, `tp()` (plurali), la lingua e `percorso()` per
 * scrivere gli indirizzi nella lingua corrente. I testi arrivano dal server già risolti (vedi testi.functions.ts).
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";

import { infoLingua, percorsoInLingua, type InfoLingua, type Lingua } from "./lingue";
import { creaTraduttore, type Testi, type Traduttore } from "./risolvi";

export type ValoreLingua = Traduttore & {
  lingua: Lingua;
  info: InfoLingua;
  testi: Testi;
  /** Indirizzo della pagina nella lingua corrente: `percorso("/contatti")` → `/en/contatti` in inglese. */
  percorso: (p: string) => string;
};

const Contesto = createContext<ValoreLingua | null>(null);

const avvisate = new Set<string>();
function segnalaMancante(chiave: string) {
  if (import.meta.env.DEV && !avvisate.has(chiave)) {
    avvisate.add(chiave);
    console.warn(
      `Testo mancante o non caricato: «${chiave}» (aggiungi la chiave al gruppo della pagina)`,
    );
  }
}

/**
 * Fornisce i testi ai componenti. Annidato dentro un altro LinguaProvider aggiunge i suoi testi a quelli di sopra
 * (la pagina aggiunge i suoi a quelli comuni di testata e piè).
 */
export function LinguaProvider({
  lingua,
  testi,
  children,
}: {
  lingua: Lingua;
  testi: Testi;
  children: ReactNode;
}) {
  const sopra = useContext(Contesto);
  const valore = useMemo<ValoreLingua>(() => {
    const tutti = sopra && sopra.lingua === lingua ? { ...sopra.testi, ...testi } : testi;
    return {
      ...creaTraduttore(lingua, tutti, segnalaMancante),
      lingua,
      info: infoLingua(lingua),
      testi: tutti,
      percorso: (p: string) => percorsoInLingua(p, lingua),
    };
  }, [sopra, lingua, testi]);
  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>;
}

const vuoto: Testi = {};
export function useLingua(): ValoreLingua {
  const v = useContext(Contesto);
  if (v) return v;
  // Fuori dal provider (non dovrebbe succedere): italiano senza testi, mai un errore che rompe la pagina.
  return {
    ...creaTraduttore("it", vuoto, segnalaMancante),
    lingua: "it",
    info: infoLingua("it"),
    testi: vuoto,
    percorso: (p: string) => p,
  };
}
