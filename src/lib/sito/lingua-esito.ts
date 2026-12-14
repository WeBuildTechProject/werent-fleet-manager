/**
 * (P5) L'esito del pagamento e il link di gestione arrivano dal gestionale senza lingua (`/prenotazione/...`): se il
 * cliente ha prenotato in un'altra lingua (salvata in sessionStorage dal percorso), la pagina si riapre nella sua
 * lingua. Solo il codice della lingua, nessun dato personale.
 */
import { useEffect } from "react";

import { eLingua, type Lingua } from "@/i18n/lingue";

import { CHIAVE_LINGUA_ESITO } from "./prenotazione";

export function useLinguaDelPercorso(linguaPagina: Lingua, conPrefisso: boolean) {
  useEffect(() => {
    if (conPrefisso) return;
    let salvata: string | null = null;
    try {
      salvata = sessionStorage.getItem(CHIAVE_LINGUA_ESITO);
    } catch {
      return;
    }
    if (!eLingua(salvata) || salvata === "it" || salvata === linguaPagina) return;
    const { pathname, search, hash } = window.location;
    window.location.replace(`/${salvata}${pathname}${search}${hash}`);
  }, [linguaPagina, conPrefisso]);
}
