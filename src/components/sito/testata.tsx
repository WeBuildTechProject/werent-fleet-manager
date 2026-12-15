/**
 * Testata del sito nuovo (`index.html` e `aggiornaTestata` della demo): logo, Gestisci prenotazione, Accedi, scelta
 * della lingua, Menu. Accedi porta all'area cliente (P8), Gestisci alla pagina P6. Il foglio «In arrivo» resta per le
 * voci del cassetto ancora senza pagina.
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
  // Chi ha aperto il foglio «In arrivo» riprende il fuoco alla chiusura (dal cassetto, il Menu).
  const apertoDa = useRef<HTMLElement | null>(null);

  return (
    <header className="testata">
      <div className="testata__riga contenitore">
        <a className="testata__logo" href={percorso("/")} aria-label={t("logo_aria")}>
          <img src="/img/werent-logo-scuro.svg" alt="WeRent" width="132" height="34" />
        </a>
        <div className="testata__azioni">
          <a className="testata__link testata__aiuto" href={percorso("/aiuto")}>
            <Icona nome="aiuto" />
            <span>{t("aiuto")}</span>
          </a>
          {/* (P6) Gestisci prenotazione: pagina con numero ed email, senza account. */}
          <a className="testata__link testata__gestisci" href={percorso("/gestisci")}>
            <Icona nome="doc" />
            <span>{t("gestisci")}</span>
          </a>
          <a className="testata__link testata__accedi" href={percorso("/accedi")} aria-label={t("accedi_registrati")}>
            <Icona nome="utente" />
            <span>{t("accedi_registrati")}</span>
          </a>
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
