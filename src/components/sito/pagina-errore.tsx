/**
 * Pagina 404 e pagina di errore (demo: «rendiPagina»), nella lingua dell'indirizzo e con la grafica nuova. Dentro le
 * pagine nuove la testata c'è già; fuori (indirizzo che non esiste) si mette solo il logo.
 */
import { useRouterState } from "@tanstack/react-router";

import { TESTI_ERRORE } from "@/i18n/errori";
import { linguaDaPercorso, percorsoInLingua } from "@/i18n/lingue";

import { Icona } from "./icona";

export function PaginaErrore({ tipo, conLogo, riprova }: { tipo: "404" | "errore"; conLogo?: boolean; riprova?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const lingua = linguaDaPercorso(pathname);
  const x = TESTI_ERRORE[lingua];
  const vai = (p: string) => percorsoInLingua(p, lingua);
  const corpo = (
    <main id="contenuto" tabIndex={-1} className="pagina-errore">
      <div className="contenitore pagina-errore__dentro">
        {tipo === "404" ? (
          <p className="pagina-errore__numero" aria-hidden="true">
            404
          </p>
        ) : null}
        <h1>{tipo === "404" ? x.titolo404 : x.titoloErrore}</h1>
        <p>{tipo === "404" ? x.testo404 : x.testoErrore}</p>
        <div className="testa-pagina__azioni">
          {riprova ? (
            <button type="button" className="btn btn--primario btn--grande" onClick={riprova}>
              {x.riprova}
            </button>
          ) : null}
          <a className={`btn btn--grande ${riprova ? "btn--bianco" : "btn--primario"}`} href={vai("/")}>
            <Icona nome="auto-l" />
            {x.cerca}
          </a>
          <a className="btn btn--bianco btn--grande" href={vai("/aiuto")}>
            {x.centro}
          </a>
          <a className="btn btn--bianco btn--grande" href={vai("/contatti")}>
            {x.contatti}
          </a>
        </div>
      </div>
    </main>
  );
  if (!conLogo) return corpo;
  return (
    <div className="sito sito--errore">
      <header className="testata">
        <div className="testata__riga contenitore">
          <a className="testata__logo" href={vai("/")} aria-label="WeRent">
            <img src="/img/werent-logo-scuro.svg" alt="WeRent" width="132" height="34" />
          </a>
        </div>
      </header>
      {corpo}
    </div>
  );
}
