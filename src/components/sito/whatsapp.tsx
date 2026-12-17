/**
 * Pulsante WhatsApp fisso in basso (studio di design del 17/12/2026, punto 1: c'era nel sito di prima). Scrive alla sede della
 * ricerca o della pagina aperta (Sardegna o Linate); senza una sede vale il primo gruppo di recapiti, come nel sito di prima.
 * - Si dissolve quando si vede il piè, che ha già i recapiti di tutte le sedi; nascosto con il banner dei cookie aperto (CSS).
 * - Non c'è dove si scrivono i dati o si paga, nel check-in e nell'area clienti: lì non deve coprire né distrarre.
 * È un link normale: funziona anche prima che il JavaScript finisca di caricare.
 */
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { useLingua } from "@/i18n/contesto";
import { percorsoSenzaLingua } from "@/i18n/lingue";
import { recapitoDellaPagina, senzaWhatsapp } from "@/lib/sito/whatsapp";

import { Icona } from "./icona";
import { gruppiRecapiti, useSediPagina } from "./sedi";

export function WhatsappFisso() {
  const { info } = useLingua();
  const sedi = useSediPagina();
  const pagina = useRouterState({ select: (s) => percorsoSenzaLingua(s.location.pathname) });
  const cercata = useRouterState({ select: (s) => (s.location.search as Record<string, unknown>)["da"] });
  const [via, setVia] = useState(false);
  const nascosto = senzaWhatsapp(pagina);

  useEffect(() => {
    const piede = document.querySelector(".piede");
    if (nascosto || !piede || typeof IntersectionObserver === "undefined") return;
    const o = new IntersectionObserver(([e]) => setVia(Boolean(e?.isIntersecting)));
    o.observe(piede);
    return () => o.disconnect();
  }, [nascosto]);

  if (nascosto) return null;
  const g = recapitoDellaPagina(gruppiRecapiti(sedi), pagina, cercata);
  if (!g?.whatsapp) return null;
  const nomi = new Intl.ListFormat(info.locale, { type: "conjunction" }).format(g.nomi);
  return (
    <a className={`wa-fisso${via ? " wa-fisso--via" : ""}`} href={`https://wa.me/${g.whatsapp}`} target="_blank" rel="noreferrer" title={nomi}>
      <Icona nome="wa" />
      <span className="wa-fisso__testo">WhatsApp</span>
      <span className="sr"> {nomi}</span>
    </a>
  );
}
