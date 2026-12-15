/**
 * Testata del sito nuovo (`index.html` e `aggiornaTestata` della demo): logo, Gestisci prenotazione, Accedi, scelta
 * della lingua, Menu. Accedi porta all'area cliente (P8), Gestisci alla pagina P6. Il foglio «In arrivo» resta per le
 * voci del cassetto ancora senza pagina.
 */
import { Suspense, lazy, useRef, useState } from "react";

import { useLingua } from "@/i18n/contesto";

import { Icona } from "./icona";
import { SceltaLingua } from "./scelta-lingua";

// (audit del 15/12/2026) Menu e foglio si scaricano quando servono, non all'apertura della pagina; il menu si anticipa
// appena il dito, il mouse o il fuoco arriva sul pulsante.
const scaricaCassetto = () => import("./cassetto");
// Pezzo non più sul server (sito ripubblicato con la pagina aperta): si ricarica la pagina, invece della pagina d'errore.
const ricarica = (): Promise<never> => {
  window.location.reload();
  return new Promise<never>(() => {});
};
const Cassetto = lazy(() => scaricaCassetto().then((m) => ({ default: m.Cassetto }), ricarica));
const Foglio = lazy(() => import("./foglio").then((m) => ({ default: m.Foglio }), ricarica));
const anticipaMenu = () => void scaricaCassetto().catch(() => {});

export function Testata() {
  const { t, percorso } = useLingua();
  const [menu, setMenu] = useState(false);
  const [inArrivo, setInArrivo] = useState(false);
  // Una volta aperti restano montati: chiudendo, Radix fa l'animazione e ridà il fuoco.
  const [menuUsato, setMenuUsato] = useState(false);
  const [foglioUsato, setFoglioUsato] = useState(false);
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
          {/* Sul telefono il testo è nascosto: il nome resta nell'aria-label (audit del 15/12/2026). */}
          <a className="testata__link testata__aiuto" href={percorso("/aiuto")} aria-label={t("aiuto")}>
            <Icona nome="aiuto" />
            <span>{t("aiuto")}</span>
          </a>
          {/* (P6) Gestisci prenotazione: pagina con numero ed email, senza account. */}
          <a className="testata__link testata__gestisci" href={percorso("/gestisci")} aria-label={t("gestisci")}>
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
            onPointerEnter={anticipaMenu}
            onFocus={anticipaMenu}
            onClick={() => {
              setMenuUsato(true);
              setMenu(true);
            }}
          >
            <Icona nome="menu" />
            <span>{t("menu")}</span>
          </button>
        </div>
      </div>
      {menuUsato ? (
        <Suspense fallback={null}>
          <Cassetto
            aperto={menu}
            onChiudi={() => setMenu(false)}
            ritorno={pulsanteMenu}
            onInArrivo={() => {
              apertoDa.current = pulsanteMenu.current;
              setMenu(false);
              setFoglioUsato(true);
              setInArrivo(true);
            }}
          />
        </Suspense>
      ) : null}
      {foglioUsato ? (
        <Suspense fallback={null}>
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
        </Suspense>
      ) : null}
    </header>
  );
}
