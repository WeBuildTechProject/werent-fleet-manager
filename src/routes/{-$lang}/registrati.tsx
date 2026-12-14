/**
 * Registrazione (pacchetto P8). Il gestionale oggi non ha la registrazione aperta: l'account dell'area riservata nasce
 * da solo dopo il primo noleggio diretto (WeRent First, prompt 22.9). La pagina lo spiega e resta «in arrivo» con il
 * contratto dell'API che manca (`POST /member/registrazione`, docs/differenze-demo-gestionale.md). Nessun modulo finto.
 */
import { createFileRoute } from "@tanstack/react-router";

import { InArrivo } from "@/components/sito/area";
import { AiutoBox } from "@/components/sito/blocchi";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/registrati")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_AREA, false),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/registrati",
      lingua: loaderData.lingua,
      titolo: t("sito.registrati.titolo"),
      descrizione: t("sito.registrati.sotto"),
      privata: true,
    });
  },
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

function Contenuto() {
  const { t, percorso } = useLingua();
  return (
    <main id="contenuto" tabIndex={-1}>
      <section className="testa-pagina testa-pagina--senza-foto" aria-labelledby="t-pagina">
        <div className="contenitore testa-pagina__dentro">
          <h1 id="t-pagina">{t("sito.registrati.titolo")}</h1>
          <p className="testa-pagina__sotto">{t("sito.registrati.sotto")}</p>
        </div>
      </section>
      <div className="contenitore accedi">
        <div className="accedi__box">
          <InArrivo livello="h2" titolo={t("sito.registrati.arrivo_t")} testo={t("sito.registrati.arrivo_p")}>
            <ul className="elenco-punti">
              <li>{t("sito.registrati.serve_1")}</li>
              <li>{t("sito.registrati.serve_2")}</li>
              <li>{t("sito.registrati.serve_3")}</li>
            </ul>
          </InArrivo>
        </div>
        <div className="accedi__lato">
          <div className="carta">
            <h2 className="accedi__h2">{t("sito.registrati.oggi_t")}</h2>
            <p>{t("sito.registrati.oggi_p")}</p>
            <div className="testa-pagina__azioni">
              <a className="btn btn--primario" href={percorso("/")}>
                {t("sito.comune.prenota")}
              </a>
              <a className="btn btn--contorno" href={percorso("/accedi")}>
                {t("sito.accedi.titolo")}
              </a>
            </div>
          </div>
        </div>
      </div>
      <AiutoBox />
    </main>
  );
}
