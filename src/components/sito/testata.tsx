/**
 * Testata del sito nuovo (`index.html` e `aggiornaTestata` della demo): logo, Gestisci prenotazione, Accedi, scelta
 * della lingua, Menu. Accedi apre per ora il foglio «In arrivo» (pagina nel pacchetto P8); Gestisci porta alla pagina P6.
 */
import { useRef, useState } from "react";

import { useLingua } from "@/i18n/contesto";

import { Cassetto } from "./cassetto";
import { Foglio } from "./foglio";
import { Icona } from "./icona";
import { SceltaLingua } from "./scelta-lingua";

export function Testata() {
  const { t, percorso } = useLingua();
  const [menu, setMenu] = useState(false);
  const [inArrivo, setInArrivo] = useState(false);
  const pulsanteMenu = useRef<HTMLButtonElement>(null);
  // Chi ha aperto il foglio «In arrivo» (Accedi o Gestisci) riprende il fuoco alla chiusura; dal cassetto, il Menu.
  const apertoDa = useRef<HTMLElement | null>(null);
  const apriInArrivo = (e: { currentTarget: HTMLElement }) => {
    apertoDa.current = e.currentTarget;
    setInArrivo(true);
  };

  return (
    <header className="testata">
      <div className="testata__riga contenitore">
        <a className="testata__logo" href={percorso("/")} aria-label={t("logo_aria")}>
          <img src="/img/werent-logo-scuro.svg" alt="WeRent" width="132" height="34" />
        </a>
        <div className="testata__azioni">
          {/* (P6) Gestisci prenotazione: pagina con numero ed email, senza account. */}
          <a className="testata__link testata__gestisci" href={percorso("/gestisci")}>
            <Icona nome="doc" />
            <span>{t("gestisci")}</span>
          </a>
          <button
            type="button"
            className="testata__link testata__accedi"
            onClick={apriInArrivo}
            aria-label={t("accedi_registrati")}
          >
            <Icona nome="utente" />
            <span>{t("accedi_registrati")}</span>
          </button>
          <SceltaLingua dove="testata" />
          <button
            ref={pulsanteMenu}
            type="button"
            className="testata__menu"
            aria-label={t("menu")}
            aria-expanded={menu}
            aria-controls="cassetto"
            onClick={() => setMenu(true)}
          >
            <Icona nome="menu" />
            <span>{t("menu")}</span>
          </button>
        </div>
      </div>
      <Cassetto
        aperto={menu}
        onChiudi={() => setMenu(false)}
        ritorno={pulsanteMenu}
        onInArrivo={() => {
          apertoDa.current = pulsanteMenu.current;
          setMenu(false);
          setInArrivo(true);
        }}
      />
      <Foglio
        aperto={inArrivo}
        onChiudi={() => setInArrivo(false)}
        ritorno={apertoDa}
        titolo={t("in_arrivo")}
        etichettaChiudi={t("sito.chiudi")}
        azioni={
          <>
            <a className="btn btn--primario" href={percorso("/contatti")}>
              {t("m_contatti")}
              <Icona nome="freccia" />
            </a>
            <button type="button" className="btn btn--bianco" onClick={() => setInArrivo(false)}>
              {t("sito.chiudi")}
            </button>
          </>
        }
      >
        <p>{t("sito.in_arrivo.testo")}</p>
      </Foglio>
    </header>
  );
}
