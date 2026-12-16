/**
 * Home nelle 9 lingue (pacchetto P4, dalla home v4 della demo): foto con la ricerca vera (sedi, orari e regole da
 * `GET /config`), fascia motto, riquadri in evidenza, oltre il noleggio, recensioni, servizi, centro aiuto, domande.
 * Recensioni (P13): solo quelle pubblicate dallo staff nel gestionale (`GET /recensioni`); senza, la sezione non c'è.
 * WeRent Business senza percentuali, First e App «in preparazione» / «in arrivo» (decisioni del 14/12/2026).
 */
import { createFileRoute } from "@tanstack/react-router";

import { Motto, Sezione, Tessera } from "@/components/sito/blocchi";
import { Hero, precaricaFotoHero } from "@/components/sito/hero";
import { Recensioni } from "@/components/sito/recensioni";
import { Ricerca } from "@/components/sito/ricerca";
import { CentroAiuto, Domande, OltreNoleggio, ServiziFoto } from "@/components/sito/vetrina";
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
      // (controllo di qualità del 16/12/2026, n. 22) Su Google il titolo dice anche dove: «Noleggio auto a Cagliari, Olbia e Milano Linate».
      titolo: t("sito.home.titolo") || t("aggiornaMeta.noleggio_auto") || "WeRent",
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
    <main id="contenuto" tabIndex={-1} className="vetrina">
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
            foto="az-trasferte"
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
            foto="partner-villa"
            titolo={t("riquadriV4HTML.diventa_partner")}
            riga={t("sito.home.partner_riga")}
            pulsante={t("riquadriV4HTML.scopri_come")}
          />
        </div>
      </Sezione>
      <OltreNoleggio />
      <Recensioni dati={recensioni} />
      <ServiziFoto />
      <CentroAiuto />
      <Domande config={config} />
    </main>
  );
}
