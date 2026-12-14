/**
 * WeRent First (pacchetto P4): «in preparazione». Decisione del responsabile del 14/12/2026: nessuna soglia, livello
 * o percentuale (la demo aveva Silver/Gold/Black e vantaggi a giorni): il programma non esiste ancora nel gestionale.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { FotoRiquadro } from "@/components/sito/foto";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_FIRST } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";

const FOTO = "first-chiave";

export const Route = createFileRoute("/{-$lang}/first")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_FIRST, false),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({ percorsoBase: "/first", lingua: loaderData.lingua, titolo: "WeRent First", descrizione: t("sito.first.sotto") });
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
      <TestaPagina titolo="WeRent First" sotto={t("sito.first.sotto")} sopra={<span className="bollo">{t("sito.comune.in_preparazione")}</span>}>
        <a className="btn btn--primario btn--grande" href={percorso("/")}>
          {t("sito.comune.prenota")}
        </a>
      </TestaPagina>
      <Sezione id="t-first" titolo={t("sito.first.cosa_t")}>
        <div className="riga-media">
          <div className="testo-lungo">
            <p>{t("sito.first.cosa_p")}</p>
          </div>
          <div className="foto-riquadro">
            <FotoRiquadro nome={FOTO} />
          </div>
        </div>
      </Sezione>
      <AiutoBox />
    </main>
  );
}
