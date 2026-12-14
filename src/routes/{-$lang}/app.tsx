/**
 * App WeRent (pacchetto P4): «in arrivo». Niente collegamenti agli store finché l'app non c'è (decisione del
 * responsabile del 14/12/2026). Le funzioni elencate sono quelle previste, al futuro.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Carta, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_APP } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";

const FOTO = "checkin-telefono";

export const Route = createFileRoute("/{-$lang}/app")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_APP, false),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/app",
      lingua: loaderData.lingua,
      titolo: t("paginaApp.l_app_werent"),
      descrizione: t("sito.app.sotto"),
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
      <TestaPagina foto={FOTO} titolo={t("paginaApp.l_app_werent")} sotto={t("sito.app.sotto")} sopra={<span className="bollo">{t("in_arrivo")}</span>}>
        <a className="btn btn--primario btn--grande" href={percorso("/")}>
          {t("sito.comune.prenota")}
        </a>
      </TestaPagina>
      <Sezione id="t-app" titolo={t("sito.app.cosa_t")} sotto={t("sito.app.cosa_p")}>
        <div className="griglia-3">
          <Carta icona="cal" titolo={t("paginaApp.prenota")} testo={t("paginaApp.auto_furgoni_e_noleggio_mensile")} />
          <Carta icona="checkin" titolo={t("paginaApp.check_in_online")} testo={t("paginaApp.dati_del_conducente_e_foto")} />
          <Carta icona="doc" titolo={t("paginaApp.chiavi_e_documenti")} testo={t("paginaApp.prenotazione_contratto_e_documenti_sempr")} />
          <Carta icona="fattura" titolo={t("paginaApp.fatture")} testo={t("paginaApp.le_fatture_anche_per_la")} />
          <Carta icona="chat" titolo={t("paginaApp.assistenza")} testo={t("paginaApp.chiama_o_scrivi_alla_sede")} />
        </div>
      </Sezione>
      <AiutoBox />
    </main>
  );
}
