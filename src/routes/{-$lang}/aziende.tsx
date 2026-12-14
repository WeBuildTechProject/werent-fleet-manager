/**
 * Aziende — WeRent Business in vetrina (pacchetto P4). Decisione del responsabile del 14/12/2026: nel gestionale non
 * esistono lo sconto Business (−15% della demo) né il codice azienda; la pagina presenta il servizio senza percentuali
 * e raccoglie una richiesta di contatto. (P12) La richiesta va al gestionale (`POST /richieste`, tipo «aziende»: ragione
 * sociale, partita IVA, SDI o PEC, sede, referente), src/lib/sito/richieste.ts.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Carta, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { ModuloRichiesta } from "@/components/sito/modulo-richiesta";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AZIENDE } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "az-lounge";

export const Route = createFileRoute("/{-$lang}/aziende")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_AZIENDE),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/aziende",
      lingua: loaderData.lingua,
      titolo: t("h1_aziende"),
      descrizione: t("sito.aziende.sotto"),
      altriLink: precaricaFotoLarga(FOTO),
    });
  },
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto config={config} />
    </LinguaProvider>
  );
}

function Contenuto({ config }: { config: WConfig | null }) {
  const { t, percorso } = useLingua();
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaPagina
        foto={FOTO}
        titolo={t("paginaAziende.noleggio_auto_e_furgoni_per")}
        sotto={t("sito.aziende.sotto")}
        sopra={<span className="bollo">WeRent Business</span>}
      >
        <a className="btn btn--primario btn--grande" href="#t-richiesta">
          {t("paginaAziende.chiedi_di_essere_ricontattato")}
        </a>
      </TestaPagina>
      <Sezione id="t-soluzioni" titolo={t("paginaAziende.il_mezzo_giusto_per_ogni")}>
        <div className="griglia-3">
          <Carta icona="auto" titolo={t("paginaAziende.auto_e_suv")} testo={t("paginaAziende.per_i_viaggi_di_lavoro")} />
          <Carta icona="posti" titolo={t("paginaAziende.minibus_9_posti")} testo={t("paginaAziende.il_team_gli_ospiti_o")} />
          <Carta icona="furgone" titolo={t("paginaAziende.furgoni")} testo={t("paginaAziende.per_attrezzature_merci_e_traslochi")} />
        </div>
        <div className="testa-pagina__azioni" style={{ marginTop: 20 }}>
          <a className="btn btn--contorno" href={percorso("/")}>
            {t("paginaAziende.vedi_le_auto")}
          </a>
          <a className="btn btn--contorno" href={percorso("/furgoni")}>
            {t("paginaAziende.vedi_i_furgoni")}
          </a>
          <a className="btn btn--contorno" href={percorso("/mensile")}>
            {t("paginaAziende.vedi_il_mensile")}
          </a>
        </div>
      </Sezione>
      <Sezione id="t-vantaggi" titolo={t("sito.aziende.vantaggi_t")} variante="scura">
        <div className="griglia-3">
          <Carta icona="fattura" titolo={t("paginaAziende.fattura_elettronica_per_ogni_noleggio")} testo={t("paginaAziende.a_ogni_noleggio_ricevi_la")} />
          <Carta icona="pin" titolo={t("sito.aziende.sedi_t")} testo={t("sito.aziende.sedi_p")} />
          <Carta icona="chat" titolo={t("sito.aziende.proposta_t")} testo={t("sito.aziende.proposta_p")} />
        </div>
      </Sezione>
      <ModuloRichiesta tipo="aziende" config={config} id="t-richiesta" titolo={t("paginaAziende.preferisci_parlarne_prima")} sotto={t("paginaAziende.lascia_i_tuoi_recapiti_werent")} />
      <AiutoBox />
    </main>
  );
}
