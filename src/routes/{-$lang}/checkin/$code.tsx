/**
 * Check-in online (pacchetto P11, `paginaCheckin` della demo). Nel gestionale oggi non c'è: la scheda della
 * prenotazione mostra «check-in online: no» (`reservation-card.ts`) e il check-in del gestionale è quello del banco al
 * rientro (`rental-ops.ts`). La pagina spiega cosa servirà (dati del conducente per CaRGOS, foto dei documenti, firma)
 * e rimanda alla prenotazione; nessun modulo che finge di salvare. Contratto dell'API che manca in
 * docs/differenze-demo-gestionale.md (P11). Il codice nel link (?t=) non va nella misurazione (tracking.tsx).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

import { InArrivo } from "@/components/sito/area";
import { AiutoBox } from "@/components/sito/blocchi";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { datiPagina, paginaPrivata } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/checkin/$code")({
  validateSearch: (s: Record<string, unknown>) => (typeof s["t"] === "string" ? { t: s["t"].slice(0, 64) } : {}),
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_AREA, false),
  head: ({ loaderData }) => paginaPrivata("/checkin", "sito.checkin.titolo", CHIAVI_AREA).head({ loaderData }),
  component: Pagina,
});

function Pagina() {
  const { lingua, testi } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto />
    </LinguaProvider>
  );
}

const PASSI = ["dati", "documenti", "firma"] as const;

function Contenuto() {
  const { t, percorso } = useLingua();
  const { code } = Route.useParams();
  const { t: gettone } = Route.useSearch();
  const numero = /^[A-Za-z0-9-]{4,40}$/.test(code) ? code.toUpperCase() : null;
  // Il link di gestione porta alla pagina della prenotazione con lo stesso codice.
  const prenotazione = numero && gettone ? `${percorso(`/prenotazione/${encodeURIComponent(numero)}`)}?t=${encodeURIComponent(gettone)}` : percorso("/gestisci");
  useEffect(() => {
    if (gettone) window.history.replaceState(null, "", window.location.pathname);
  }, [gettone]);
  return (
    <main id="contenuto" tabIndex={-1}>
      <section className="testa-pagina testa-pagina--senza-foto" aria-labelledby="t-pagina">
        <div className="contenitore testa-pagina__dentro">
          <p className="legale-occhiello">{numero ? <bdi dir="ltr">{numero}</bdi> : null}</p>
          <h1 id="t-pagina">{t("sito.checkin.titolo")}</h1>
          <p className="testa-pagina__sotto">{t("sito.checkin.sotto")}</p>
        </div>
      </section>
      <div className="contenitore area-corpo">
        <InArrivo livello="h2" titolo={t("sito.checkin.arrivo_t")} testo={t("sito.checkin.arrivo_p")}>
          <p style={{ marginTop: 12 }}>
            <a className="btn btn--primario" href={prenotazione}>
              {t("sito.checkin.vai_prenotazione")}
              <Icona nome="freccia" />
            </a>
          </p>
        </InArrivo>
        <ol className="passi-numerati" style={{ marginTop: 24 }}>
          {PASSI.map((p) => (
            <li key={p}>
              <h3>{t(`sito.checkin.${p}_t`)}</h3>
              <p>{t(`sito.checkin.${p}_p`)}</p>
            </li>
          ))}
        </ol>
        <p className="nota-piccola" style={{ marginTop: 16 }}>
          {t("sito.checkin.al_banco")}
        </p>
      </div>
      <AiutoBox />
    </main>
  );
}
