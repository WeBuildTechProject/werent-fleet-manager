/**
 * Noleggio furgoni (pacchetto P4, dalla pagina furgoni della demo): ricerca vera per i furgoni, motto, usi, i furgoni
 * del gestionale (categorie commerciali di `/config`), cosa serve al ritiro, aziende, aiuto.
 * Tolti i numeri della demo che il gestionale non conosce («15% in meno», «attivazione entro 24 ore»).
 */
import { createFileRoute } from "@tanstack/react-router";

import { Motto, Sezione, Tessera } from "@/components/sito/blocchi";
import { Hero, precaricaFotoHero } from "@/components/sito/hero";
import { Recensioni } from "@/components/sito/recensioni";
import { Ricerca } from "@/components/sito/ricerca";
import { CentroAiuto, DOMANDE_FURGONI, Domande, FlottaCategorie, OltreNoleggio, Perche, ServiziFoto } from "@/components/sito/vetrina";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_FURGONI } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import { perTipo } from "@/lib/sito/prenotazione";
import { caricaRecensioni, type WRecensioni } from "@/lib/sito/recensioni";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "furgone-cantiere";

export const Route = createFileRoute("/{-$lang}/furgoni")({
  loader: async ({ params }) => {
    const [dati, recensioni] = await Promise.all([datiPagina(params.lang, CHIAVI_FURGONI), caricaRecensioni()]);
    return { ...dati, recensioni };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/furgoni",
      lingua: loaderData.lingua,
      titolo: t("h1_furgoni"),
      descrizione: t("sito.furgoni.descrizione"),
      altriLink: precaricaFotoHero(FOTO),
    });
  },
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config, recensioni } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto config={config} recensioni={recensioni} />
    </LinguaProvider>
  );
}

function Contenuto({ config, recensioni }: { config: WConfig | null; recensioni: WRecensioni | null }) {
  const { t, percorso } = useLingua();
  const furgoni = config ? perTipo(config.categories, "furgone") : [];
  const usi = [
    ["furgone-trasloco", "trasloco", "casa_nuova_cantina_mobili_carichi"],
    ["furgone-cantiere", "lavoro_e_cantiere", "attrezzi_e_materiali_con_il"],
    ["furgone-consegne", "consegne", "picchi_di_lavoro_stagione_spedizioni"],
    ["furgone-eventi", "eventi_e_fiere", "allestimenti_impianti_materiale_per_lo"],
  ] as const;
  return (
    <main id="contenuto" tabIndex={-1} className="vetrina">
      <Hero foto={FOTO} alt={t("altSfondo.immagine_illustrativa_furgone_a_noleggio")} titolo={t("h1_furgoni")} titoloNascosto>
        <Ricerca config={config} tipo="furgone" daIndirizzo />
      </Hero>
      <Motto frase={t("mottoTesti.noleggio_furgoni_di_qualita_a")} riga={t("mottoHTML.il_prezzo_totale_prima_di")} />
      <Sezione id="t-usi" titolo={t("furgoniSezioniHTML.per_cosa_ti_serve")}>
        <div className="tessere">
          {usi.map(([foto, titolo, riga]) => (
            <Tessera
              key={titolo}
              href="#contenuto"
              foto={foto}
              titolo={t(`furgoniSezioniHTML.${titolo}`)}
              riga={t(`furgoniSezioniHTML.${riga}`)}
              pulsante={t("furgoniSezioniHTML.cerca_un_furgone")}
            />
          ))}
        </div>
      </Sezione>
      {furgoni.length ? (
        <Sezione id="t-flotta" titolo={t("sito.furgoni.flotta_t")} sotto={t("sito.furgoni.flotta_p")} variante="grigia">
          <FlottaCategorie categorie={furgoni} href="#contenuto" />
        </Sezione>
      ) : null}
      <Perche
        id="t-aziende"
        foto="furgone-consegne"
        titolo={t("furgoniSezioniHTML.furgoni_per_la_tua_azienda")}
        voci={[
          [t("sito.aziende.proposta_t"), t("sito.furgoni.aziende_p")],
          [t("furgoniSezioniHTML.fattura_elettronica"), t("furgoniSezioniHTML.emessa_per_ogni_noleggio")],
          [t("m_mensile"), t("sito.furgoni.aziende_mensile")],
        ]}
      >
        <a className="btn btn--bianco btn--grande" href={percorso("/aziende")}>
          {t("bf_btn")}
        </a>
      </Perche>
      <OltreNoleggio />
      <Recensioni dati={recensioni} />
      <ServiziFoto furgoni />
      <CentroAiuto />
      <Domande config={config} domande={DOMANDE_FURGONI} />
    </main>
  );
}
