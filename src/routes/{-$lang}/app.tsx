/**
 * App WeRent (pacchetto P4): «in arrivo». Niente collegamenti agli store finché l'app non c'è (decisione del
 * responsabile del 14/12/2026). Le funzioni elencate sono quelle previste, al futuro.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Carta, Sezione } from "@/components/sito/blocchi";
import { FotoAuto } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_APP } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";

const FOTO_AUTO = "mese-c3";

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
        <div className="contenitore testa-pagina__dentro testa-pagina__dentro--due">
          <div className="testa-pagina__colonna">
            <span className="bollo">{t("in_arrivo")}</span>
            <h1 id="t-pagina">{t("paginaApp.l_app_werent")}</h1>
            <p className="testa-pagina__sotto">{t("sito.app.sotto")}</p>
            <div className="testa-pagina__azioni">
              <a className="btn btn--primario btn--grande" href={percorso("/")}>
                {t("sito.comune.prenota")}
              </a>
              <a className="btn btn--bianco btn--grande" href={percorso("/area")}>
                {t("sito.app.area")}
              </a>
            </div>
          </div>
          <TelefonoFinto />
        </div>
      </section>
      <Sezione id="t-app" titolo={t("sito.app.cosa_t")} sotto={t("sito.app.cosa_p")}>
        <div className="griglia-3">
          <Carta icona="cal" titolo={t("paginaApp.prenota")} testo={t("paginaApp.auto_furgoni_e_noleggio_mensile")} />
          <Carta icona="checkin" titolo={t("paginaApp.check_in_online")} testo={t("paginaApp.dati_del_conducente_e_foto")} />
          <Carta icona="doc" titolo={t("paginaApp.chiavi_e_documenti")} testo={t("paginaApp.prenotazione_contratto_e_documenti_sempr")} />
          <Carta icona="fattura" titolo={t("paginaApp.fatture")} testo={t("paginaApp.le_fatture_anche_per_la")} />
          <Carta icona="chat" titolo={t("paginaApp.assistenza")} testo={t("paginaApp.chiama_o_scrivi_alla_sede")} />
        </div>
        <p className="avviso-riga" style={{ marginTop: 20 }}>
          <Icona nome="info" />
          <span>
            {t("sito.app.intanto")} <a href={percorso("/checkin")}>{t("m_checkin")}</a> · <a href={percorso("/gestisci")}>{t("gestisci")}</a>
          </span>
        </p>
      </Sezione>
      <AiutoBox />
    </main>
  );
}

/** Schermata disegnata dell'app (demo: «mockTelefonoHTML»): solo figura, niente dati veri e niente marche. */
function TelefonoFinto() {
  const { t } = useLingua();
  return (
    <div className="tel-finto" aria-hidden="true">
      <div className="tel-finto__schermo">
        <div className="tel-finto__testa">
          <img src="/img/werent-logo-chiaro.svg" alt="" width="76" height="20" />
          <Icona nome="utente" />
        </div>
        <div className="tel-finto__carta">
          <small>{t("mockTelefonoHTML.il_tuo_prossimo_noleggio")}</small>
          <FotoAuto nome={FOTO_AUTO} alt="" />
          <span className="tel-finto__riga">
            <span>{t("dati.sedi.CAG.breve")}</span>
            <span>{t("mockTelefonoHTML.ven_12_dic_10_00")}</span>
          </span>
          <span className="tel-finto__ok">
            <Icona nome="check" />
            {t("mockTelefonoHTML.check_in_fatto")}
          </span>
        </div>
        <div className="tel-finto__azioni">
          <span>
            <Icona nome="doc" />
            {t("mockTelefonoHTML.documenti")}
          </span>
          <span>
            <Icona nome="fattura" />
            {t("mockTelefonoHTML.fattura")}
          </span>
          <span>
            <Icona nome="chat" />
            {t("mockTelefonoHTML.sede")}
          </span>
        </div>
        <span className="tel-finto__btn">{t("mockTelefonoHTML.prenota_un_auto")}</span>
      </div>
    </div>
  );
}
