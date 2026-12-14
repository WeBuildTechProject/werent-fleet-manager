/**
 * Noleggio furgoni (pacchetto P4, dalla pagina furgoni della demo): ricerca vera per i furgoni, motto, usi, i furgoni
 * del gestionale (categorie commerciali di `/config`), cosa serve al ritiro, aziende, aiuto.
 * Tolti i numeri della demo che il gestionale non conosce («15% in meno», «attivazione entro 24 ore»).
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Carta, Motto, Sezione, Tessera } from "@/components/sito/blocchi";
import { FotoAuto } from "@/components/sito/foto";
import { Hero, precaricaFotoHero } from "@/components/sito/hero";
import { Icona } from "@/components/sito/icona";
import { Ricerca } from "@/components/sito/ricerca";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_FURGONI } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import { fotoCategoria, perTipo } from "@/lib/sito/prenotazione";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "furgone-cantiere";

export const Route = createFileRoute("/{-$lang}/furgoni")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_FURGONI),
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
  const { lingua, testi, config } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto config={config} />
    </LinguaProvider>
  );
}

function Contenuto({ config }: { config: WConfig | null }) {
  const { t, tp, percorso } = useLingua();
  const furgoni = config ? perTipo(config.categories, "furgone") : [];
  const usi = [
    ["furgone-trasloco", "trasloco", "casa_nuova_cantina_mobili_carichi"],
    ["furgone-cantiere", "lavoro_e_cantiere", "attrezzi_e_materiali_con_il"],
    ["furgone-consegne", "consegne", "picchi_di_lavoro_stagione_spedizioni"],
    ["furgone-eventi", "eventi_e_fiere", "allestimenti_impianti_materiale_per_lo"],
  ] as const;
  return (
    <main id="contenuto" tabIndex={-1}>
      <Hero foto={FOTO} alt={t("altSfondo.immagine_illustrativa_furgone_a_noleggio")} titolo={t("h1_furgoni")} titoloNascosto>
        <Ricerca config={config} tipo="furgone" />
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
          <ul className="elenco-auto">
            {furgoni.map((c) => (
              <li key={c.id}>
                <article className="auto">
                  <div className="auto__testa">
                    <span className="auto__cat">{c.name}</span>
                    <h3 className="auto__nome">{c.exampleModels ?? c.name}</h3>
                  </div>
                  <div className="auto__foto">
                    <FotoAuto nome={fotoCategoria(c)} alt="" />
                  </div>
                  <ul className="auto__dati">
                    {c.seats ? (
                      <li>
                        <Icona nome="posti" />
                        {tp("plurale.posti", c.seats)}
                      </li>
                    ) : null}
                    {c.transmission ? (
                      <li>
                        <Icona nome="cambio" />
                        {c.transmission.toLowerCase().startsWith("auto") ? t("schedaAuto.automatico") : t("schedaAuto.manuale")}
                      </li>
                    ) : null}
                  </ul>
                </article>
              </li>
            ))}
          </ul>
        </Sezione>
      ) : null}
      <Sezione id="t-serve" titolo={t("serve_titolo")}>
        <div className="griglia-3">
          <Carta icona="patente" titolo={t("serve_1_t")} testo={t("sito.furgoni.serve_patente")} />
          <Carta icona="doc" titolo={t("serve_2_t")} testo={t("serve_2")} />
          <Carta icona="carta" titolo={t("serve_3_t")} testo={t("sito.furgoni.serve_carta")} />
        </div>
      </Sezione>
      <Sezione id="t-aziende" titolo={t("furgoniSezioniHTML.furgoni_per_la_tua_azienda")} variante="scura">
        <div className="riga-media">
          <div className="testo-lungo">
            <p>{t("sito.furgoni.aziende_p")}</p>
            <a className="btn btn--bianco" href={percorso("/aziende")}>
              {t("bf_btn")}
              <Icona nome="freccia" />
            </a>
          </div>
          <ul className="elenco-spunte">
            <li>
              <Icona nome="fattura" />
              <span>
                <strong>{t("furgoniSezioniHTML.fattura_elettronica")}</strong> — {t("furgoniSezioniHTML.emessa_per_ogni_noleggio")}
              </span>
            </li>
            <li>
              <Icona nome="mese" />
              <span>{t("sito.furgoni.aziende_mensile")}</span>
            </li>
          </ul>
        </div>
      </Sezione>
      <AiutoBox />
    </main>
  );
}
