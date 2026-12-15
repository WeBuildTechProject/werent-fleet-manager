/**
 * WeRent First (pacchetto P4): «in preparazione». Decisione del responsabile del 14/12/2026: nessuna soglia, livello
 * o percentuale (la demo aveva Silver/Gold/Black e vantaggi a giorni): il programma non esiste ancora nel gestionale.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Sezione } from "@/components/sito/blocchi";
import { FotoRiquadro } from "@/components/sito/foto";
import { Passi } from "@/components/sito/vetrina";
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
      <section className="testa-pagina testa-pagina--senza-foto" aria-labelledby="t-pagina">
        <div className="contenitore testa-pagina__dentro testa-pagina__dentro--due">
          <div className="testa-pagina__colonna">
            <span className="bollo">{t("sito.comune.in_preparazione")}</span>
            <h1 id="t-pagina">WeRent First</h1>
            <p className="testa-pagina__sotto">{t("sito.first.sotto")}</p>
            <div className="testa-pagina__azioni">
              <a className="btn btn--primario btn--grande" href={percorso("/registrati")}>
                {t("sito.registrati.titolo")}
              </a>
              <a className="btn btn--bianco btn--grande" href={percorso("/")}>
                {t("sito.comune.prenota")}
              </a>
            </div>
          </div>
          {/* Carta disegnata senza livelli: Silver, Gold e Black della demo non sono confermati. */}
          <div className="carta-first" aria-hidden="true">
            <img src="/img/werent-logo-scuro.svg" alt="" width="120" height="31" />
            <b>First</b>
          </div>
        </div>
      </section>
      <Sezione id="t-passi" titolo={t("sito.first.passi_t")}>
        <Passi
          voci={[
            [t("sito.first.p1_t"), t("sito.first.p1")],
            [t("sito.first.p2_t"), t("sito.first.p2")],
            [t("sito.first.p3_t"), t("sito.first.p3")],
          ]}
        />
      </Sezione>
      <Sezione id="t-first" titolo={t("sito.first.cosa_t")} variante="grigia">
        <div className="riga-media">
          <div className="testo-lungo">
            <p>{t("sito.first.cosa_p")}</p>
            <p>
              <a className="sezione__link" href={percorso("/aziende")}>
                {t("sito.first.aziende")}
              </a>
            </p>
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
