/**
 * Home nuova nelle 9 lingue, minima (P3): testata, foto grande con titolo e «Prenota», piè. Il resto della home
 * (ricerca, riquadri, recensioni, domande) è il pacchetto P4.
 * Sostituisce la home di prima (src/routes/index.tsx, che resta nella storia di git e su main).
 */
import { createFileRoute } from "@tanstack/react-router";

import { testiDellaPagina } from "@/i18n/carica";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_HOME } from "@/i18n/gruppi";
import { Hero, precaricaFotoHero } from "@/components/sito/hero";
import { Icona } from "@/components/sito/icona";
import { linguaDaParametro } from "@/i18n/lingue";
import { creaTraduttore } from "@/i18n/risolvi";
import { linkLingue } from "@/i18n/seo-lingue";

const FOTO_HERO = "studio-suv";

export const Route = createFileRoute("/{-$lang}/")({
  loader: ({ params }) => testiDellaPagina(linguaDaParametro(params.lang), CHIAVI_HOME),
  head: ({ params, loaderData }) => {
    const lingua = linguaDaParametro(params.lang);
    const { t } = creaTraduttore(lingua, loaderData ?? {});
    const titolo = `${t("aggiornaMeta.noleggio_auto") || "WeRent"} | WeRent`;
    const descrizione = t("sito.home.descrizione");
    const links = linkLingue("/", lingua);
    return {
      meta: [
        { title: titolo },
        { name: "description", content: descrizione },
        { property: "og:title", content: titolo },
        { property: "og:description", content: descrizione },
        { property: "og:url", content: links[0]!.href },
      ],
      links: [...links, ...precaricaFotoHero(FOTO_HERO)],
    };
  },
  component: Home,
});

function Home() {
  const { lang } = Route.useParams();
  return (
    <LinguaProvider lingua={linguaDaParametro(lang)} testi={Route.useLoaderData()}>
      <ContenutoHome />
    </LinguaProvider>
  );
}

function ContenutoHome() {
  const { t } = useLingua();
  return (
    <main id="contenuto" tabIndex={-1}>
      <Hero
        foto={FOTO_HERO}
        alt={t("altSfondo.immagine_illustrativa_suv_a_noleggio")}
        titolo={t("h1_auto")}
      >
        <p className="hero4__riga">{t("mottoHTML.il_prezzo_totale_prima_di")}</p>
        {/* La ricerca con date e sede arriva col pacchetto P4/P5: per ora si va alla prenotazione di oggi. */}
        <a className="btn btn--primario btn--grande" href="/prenota">
          {t("m_prenota")}
          <Icona nome="freccia" />
        </a>
      </Hero>
    </main>
  );
}
