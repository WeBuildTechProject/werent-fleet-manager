/**
 * Home nelle 9 lingue (pacchetto P4, dalla home v4 della demo): foto con la ricerca vera (sedi, orari e regole da
 * `GET /config`), fascia motto, riquadri in evidenza, altri prodotti, servizi, aiuto.
 * Recensioni (P13): solo quelle pubblicate dallo staff nel gestionale (`GET /recensioni`); senza, la sezione non c'è.
 * WeRent Business senza percentuali, First e App «in preparazione» / «in arrivo» (decisioni del 14/12/2026).
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Motto, Prodotto, Servizi, Sezione, Tessera } from "@/components/sito/blocchi";
import { Hero, precaricaFotoHero } from "@/components/sito/hero";
import { Recensioni } from "@/components/sito/recensioni";
import { Ricerca } from "@/components/sito/ricerca";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_HOME } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import { leggiRicerca } from "@/lib/sito/prenotazione";
import { caricaRecensioni, type WRecensioni } from "@/lib/sito/recensioni";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO_HERO = "studio-suv";

export const Route = createFileRoute("/{-$lang}/")({
  loader: async ({ params }) => {
    const [dati, recensioni] = await Promise.all([datiPagina(params.lang, CHIAVI_HOME), caricaRecensioni()]);
    return { ...dati, recensioni };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/",
      lingua: loaderData.lingua,
      titolo: t("aggiornaMeta.noleggio_auto") || "WeRent",
      descrizione: t("sito.home.descrizione"),
      altriLink: precaricaFotoHero(FOTO_HERO),
    });
  },
  component: Home,
});

function Home() {
  const { lingua, testi, config, recensioni } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <ContenutoHome config={config} recensioni={recensioni} />
    </LinguaProvider>
  );
}

function ContenutoHome({ config, recensioni }: { config: WConfig | null; recensioni: WRecensioni | null }) {
  const { t, percorso } = useLingua();
  // Ricerca già fatta (ritorno con «Modifica»): i campi ripartono da lì.
  const iniziale = typeof window === "undefined" ? undefined : leggiRicerca(Object.fromEntries(new URLSearchParams(window.location.search)));
  return (
    <main id="contenuto" tabIndex={-1}>
      <Hero foto={FOTO_HERO} alt={t("altSfondo.immagine_illustrativa_suv_a_noleggio")} titolo={t("h1_auto")} titoloNascosto>
        <Ricerca config={config} iniziale={iniziale} />
      </Hero>
      <Motto frase={t("mottoTesti.noleggio_auto_di_qualita_a")} riga={t("mottoHTML.il_prezzo_totale_prima_di")} />
      <Sezione id="t-evidenza" titolo={t("riquadriV4HTML.in_evidenza")}>
        <div className="tessere">
          <Tessera
            larga
            verde
            href={percorso("/aziende")}
            foto="az-lounge"
            bollo="WeRent Business"
            titolo={t("riquadriV4HTML.noleggio_per_le_aziende")}
            riga={t("sito.home.aziende_riga")}
            pulsante={t("bf_btn")}
          />
          <Tessera
            href={percorso("/mensile")}
            foto="mensile-crossover"
            titolo={t("riquadriV4HTML.scegli_il_noleggio_mensile")}
            riga={t("sito.home.mensile_riga")}
            pulsante={t("sito.comune.richiedi_preventivo")}
          />
          <Tessera
            href={percorso("/partner")}
            foto="pt-hotel"
            titolo={t("riquadriV4HTML.diventa_partner")}
            riga={t("sito.home.partner_riga")}
            pulsante={t("riquadriV4HTML.scopri_come")}
          />
        </div>
      </Sezione>
      <Sezione id="t-altri" titolo={t("altriProdottiHTML.oltre_il_noleggio")} variante="grigia">
        <div className="prodotti">
          <Prodotto
            href={percorso("/furgoni")}
            foto="furgone-trasloco"
            titolo={t("riquadriV4HTML.noleggio_furgoni")}
            riga={t("riquadriV4HTML.per_traslochi_e_lavoro_prezzo")}
            pulsante={t("riquadriV4HTML.mostra_furgoni")}
          />
          <Prodotto
            href={percorso("/app")}
            foto="checkin-telefono"
            titolo={t("r_app_t")}
            riga={t("r_app_p")}
            pulsante={t("r_app_b")}
            etichetta={t("in_arrivo")}
          />
          <Prodotto
            href={percorso("/first")}
            foto="first-chiave"
            titolo="WeRent First"
            riga={t("sito.home.first_riga")}
            pulsante={t("sito.home.first_btn")}
            etichetta={t("sito.comune.in_preparazione")}
          />
        </div>
      </Sezione>
      <Sezione id="t-servizi" titolo={t("servizi_t")}>
        <Servizi
          voci={[
            { icona: "lucchetto", titolo: t("sito.servizi.pagamento_t"), testo: t("sito.servizi.pagamento_p") },
            {
              icona: "soccorso",
              // «Assistenza 24 ore» della demo: orario da verificare, qui senza ore.
              titolo: t("sito.servizi.assistenza_t"),
              testo: t("sito.servizi.assistenza_p"),
              href: percorso("/contatti"),
              vai: t("serviziHTML.assistenza"),
            },
            {
              icona: "auto",
              titolo: t("s_flotta"),
              testo: t("s_flotta_p"),
              href: percorso("/chi-siamo"),
              vai: t("serviziHTML.la_flotta"),
            },
            {
              icona: "palazzo",
              titolo: t("s_business"),
              testo: t("s_business_p"),
              href: percorso("/aziende"),
              vai: "WeRent Business",
            },
          ]}
        />
      </Sezione>
      <Recensioni dati={recensioni} />
      <AiutoBox />
    </main>
  );
}
