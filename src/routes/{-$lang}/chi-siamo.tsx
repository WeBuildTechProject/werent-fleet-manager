/**
 * Chi siamo (pacchetto P4, dalla pagina della demo): il marchio, il modo di noleggiare, la flotta, le persone, la
 * società. Tolti i numeri e i programmi che il gestionale non ha («auto al massimo 2 anni», livelli Silver/Gold/Black,
 * «15% già nel prezzo», cauzione «entro 30 giorni»). Dati della società da src/lib/company.ts.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Carta, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { FotoRiquadro, precaricaFotoLarga } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_CHI_SIAMO } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { datiPagina } from "@/lib/sito/pagina";

const FOTO = "cs-tunnel";

export const Route = createFileRoute("/{-$lang}/chi-siamo")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_CHI_SIAMO, false),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/chi-siamo",
      lingua: loaderData.lingua,
      titolo: t("paginaChiSiamo.chi_siamo"),
      descrizione: t("paginaChiSiamo.noleggiamo_auto_e_furgoni_a"),
      altriLink: precaricaFotoLarga(FOTO),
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
      <TestaPagina foto={FOTO} titolo={t("paginaChiSiamo.chi_siamo")} sotto={t("paginaChiSiamo.auto_e_furgoni_di_qualita")} />
      <Sezione id="t-marchio" titolo={t("paginaChiSiamo.il_marchio_di_noleggio_di")}>
        <div className="riga-media">
          <div className="testo-lungo">
            <p>{t("paginaChiSiamo.noleggiamo_auto_e_furgoni_a")}</p>
            <p>{t("sito.chi_siamo.regole")}</p>
          </div>
          <div className="foto-riquadro">
            <FotoRiquadro nome="cs-garage" />
          </div>
        </div>
      </Sezione>
      <Sezione id="t-modo" titolo={t("paginaChiSiamo.il_nostro_modo_di_noleggiare")} variante="grigia">
        <ol className="passi-numerati">
          <li>
            <h3>{t("paginaChiSiamo.scegli")}</h3>
            <p>{t("paginaChiSiamo.auto_o_furgone_scegli_il")}</p>
          </li>
          <li>
            <h3>{t("paginaChiSiamo.atterri")}</h3>
            <p>{t("paginaChiSiamo.ritiro_e_riconsegna_in_aeroporto")}</p>
          </li>
          <li>
            <h3>{t("paginaChiSiamo.viaggi")}</h3>
            <p>{t("paginaChiSiamo.assistenza_dalla_sede_al_telefono")}</p>
          </li>
        </ol>
      </Sezione>
      <Sezione id="t-flotta" titolo={t("paginaChiSiamo.la_flotta")}>
        <div className="griglia-3">
          <Carta icona="auto" titolo={t("paginaChiSiamo.la_flotta")} testo={t("sito.chi_siamo.flotta")} />
          <Carta icona="utente" titolo={t("paginaChiSiamo.le_persone")} testo={t("paginaChiSiamo.per_tutto_il_noleggio_parli")} />
          <Carta icona="stretta" titolo={t("paginaChiSiamo.hotel_e_agenzie")} testo={t("sito.chi_siamo.partner")} />
        </div>
      </Sezione>
      <Sezione id="t-societa" titolo={t("paginaChiSiamo.la_societa")} variante="grigia">
        <dl className="orari">
          <dt>{t("paginaChiSiamo.ragione_sociale")}</dt>
          <dd>{company.name}</dd>
          <dt>{t("paginaChiSiamo.sede_legale")}</dt>
          <dd>{company.legalAddress}</dd>
          <dt>{t("paginaChiSiamo.partita_iva")}</dt>
          <dd>
            <bdi dir="ltr">IT{company.vat}</bdi>
          </dd>
        </dl>
      </Sezione>
      <Sezione id="t-prenota" titolo={t("paginaChiSiamo.prenota_il_prossimo_viaggio")}>
        <div className="testa-pagina__azioni">
          <a className="btn btn--primario btn--grande" href={percorso("/")}>
            <Icona nome="auto-l" />
            {t("paginaChiSiamo.prenota_un_auto")}
          </a>
          <a className="btn btn--contorno btn--grande" href={percorso("/furgoni")}>
            <Icona nome="furgone-l" />
            {t("paginaChiSiamo.prenota_un_furgone")}
          </a>
        </div>
      </Sezione>
      <AiutoBox />
    </main>
  );
}
