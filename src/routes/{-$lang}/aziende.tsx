/**
 * Aziende — WeRent Business in vetrina (pacchetto P4). Decisione del responsabile del 14/12/2026: nel gestionale non
 * esistono lo sconto Business (−15% della demo) né il codice azienda; la pagina presenta il servizio senza percentuali
 * e raccoglie una richiesta di contatto. (P12) La richiesta va al gestionale (`POST /richieste`, tipo «aziende»: ragione
 * sociale, partita IVA, SDI o PEC, sede, referente), src/lib/sito/richieste.ts.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { ModuloRichiesta } from "@/components/sito/modulo-richiesta";
import { ElencoDomande, Passi, Punti, SchedeFoto, Vantaggi } from "@/components/sito/vetrina";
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
    <main id="contenuto" tabIndex={-1} className="vetrina">
      <TestaPagina
        foto={FOTO}
        titolo={t("paginaAziende.noleggio_auto_e_furgoni_per")}
        sotto={t("sito.aziende.sotto")}
        sopra={<span className="bollo">WeRent Business</span>}
        sottoAzioni={
          <Punti
            voci={[t("paginaAziende.fattura_elettronica_per_ogni_noleggio"), t("sito.aziende.sedi_t"), t("sito.aziende.proposta_t")]}
          />
        }
      >
        <a className="btn btn--primario btn--grande" href="#t-richiesta">
          {t("paginaAziende.chiedi_di_essere_ricontattato")}
        </a>
        <a className="btn btn--bianco btn--grande" href={percorso("/")}>
          {t("paginaAziende.vedi_le_auto")}
        </a>
      </TestaPagina>
      <Sezione id="t-vantaggi" titolo={t("paginaAziende.i_vantaggi_werent_business")}>
        <Vantaggi
          voci={[
            ["fattura", t("paginaAziende.fattura_elettronica_per_ogni_noleggio"), t("paginaAziende.a_ogni_noleggio_ricevi_la")],
            ["chat", t("sito.aziende.proposta_t"), t("sito.aziende.proposta_p")],
            ["aereo", t("sito.aziende.sedi_t"), t("sito.aziende.sedi_p")],
            ["euro", t("sito.partner.prezzo_t"), t("mottoHTML.il_prezzo_totale_prima_di")],
          ]}
        />
      </Sezione>
      <Sezione id="t-soluzioni" titolo={t("paginaAziende.soluzioni_per_la_tua_azienda")} variante="scura">
        <SchedeFoto
          scure
          voci={[
            {
              foto: "az-trasferte",
              titolo: t("paginaAziende.trasferte_e_clienti"),
              testo: t("paginaAziende.dall_aeroporto_direttamente_all_incontro"),
              href: percorso("/"),
              vai: t("paginaAziende.vedi_le_auto"),
            },
            {
              foto: "furgone-cantiere",
              titolo: t("paginaAziende.cantieri_e_consegne"),
              testo: t("paginaAziende.il_furgone_pronto_quando_parte"),
              href: percorso("/furgoni"),
              vai: t("paginaAziende.vedi_i_furgoni"),
            },
            {
              foto: "mensile-crossover",
              titolo: t("paginaAziende.noleggio_mensile"),
              testo: t("sito.aziende.mensile_p"),
              href: percorso("/mensile"),
              vai: t("paginaAziende.vedi_il_mensile"),
            },
          ]}
        />
      </Sezione>
      <Sezione id="t-mezzi" titolo={t("paginaAziende.il_mezzo_giusto_per_ogni")}>
        <SchedeFoto
          scure
          voci={[
            {
              // (revisione del 15/12/2026) Una compatta della nostra flotta: il SUV sportivo di prima prometteva altro.
              foto: "mese-c3",
              inStudio: true,
              titolo: t("paginaAziende.auto_e_suv"),
              testo: t("paginaAziende.per_i_viaggi_di_lavoro"),
              href: percorso("/"),
              vai: t("paginaAziende.vedi_le_auto"),
            },
            {
              foto: "az-mezzo-minibus",
              titolo: t("paginaAziende.minibus_9_posti"),
              testo: t("paginaAziende.il_team_gli_ospiti_o"),
              href: percorso("/"),
              vai: t("paginaAziende.vedi_il_minibus"),
            },
            {
              foto: "az-mezzo-furgone",
              titolo: t("paginaAziende.furgoni"),
              testo: t("paginaAziende.per_attrezzature_merci_e_traslochi"),
              href: percorso("/furgoni"),
              vai: t("paginaAziende.vedi_i_furgoni"),
            },
          ]}
        />
      </Sezione>
      {/* La demo mostrava l'area aziende come se ci fosse già: nel gestionale non esiste, quindi lo si dice. */}
      <section className="sezione fascia-verde" aria-labelledby="t-area">
        <div className="contenitore fascia-verde__dentro">
          <div>
            <span className="bollo">{t("sito.comune.in_preparazione")}</span>
            <h2 id="t-area">{t("sito.aziende.area_t")}</h2>
            <p>{t("sito.aziende.area_p")}</p>
          </div>
          <ul className="elenco-spunte">
            {(["area_1", "area_2", "area_3"] as const).map((k) => (
              <li key={k}>
                <Icona nome="check" />
                <span>{t(`sito.aziende.${k}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <Sezione id="t-come" titolo={t("sito.aziende.come_t")} variante="grigia">
        <Passi
          voci={[
            [t("sito.aziende.p1_t"), t("sito.aziende.p1")],
            [t("sito.aziende.p2_t"), t("sito.aziende.p2")],
            [t("sito.aziende.p3_t"), t("sito.aziende.p3")],
          ]}
        />
      </Sezione>
      <ModuloRichiesta tipo="aziende" config={config} id="t-richiesta" titolo={t("paginaAziende.preferisci_parlarne_prima")} sotto={t("paginaAziende.lascia_i_tuoi_recapiti_werent")} />
      <Sezione id="t-domande" titolo={t("paginaAziende.domande_delle_aziende")}>
        <ElencoDomande
          config={config}
          domande={[
            ["paginaAziende.come_funziona_la_fattura", "fattura-elettronica"],
            ["q6", "carte"],
            ["paginaAziende.chi_puo_guidare", "eta"],
            ["paginaAziende.cosa_serve_al_ritiro", "documenti-ritiro"],
            ["paginaAziende.si_puo_riconsegnare_in_un", "altra-sede"],
            ["paginaAziende.si_puo_modificare_o_cancellare", "cancellazione"],
          ]}
        />
      </Sezione>
      <AiutoBox />
    </main>
  );
}
