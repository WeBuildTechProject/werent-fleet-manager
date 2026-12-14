/**
 * Home nuova nelle 9 lingue (P2: indirizzi e testi; la grafica arriva col pacchetto P3, il resto della home col P4).
 * Sostituisce la home di prima (src/routes/index.tsx, che resta nella storia di git e su main).
 */
import { createFileRoute } from "@tanstack/react-router";

import { testiDellaPagina } from "@/i18n/carica";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_HOME } from "@/i18n/gruppi";
import { LINGUE, linguaDaParametro, percorsoInLingua } from "@/i18n/lingue";
import { creaTraduttore } from "@/i18n/risolvi";
import { linkLingue } from "@/i18n/seo-lingue";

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
      links,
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
    <main id="contenuto">
      <h1>{t("h1_auto")}</h1>
      <p>{t("mottoHTML.il_prezzo_totale_prima_di")}</p>
      <ul>
        {LINGUE.map((l) => (
          <li key={l.codice}>
            <a href={percorsoInLingua("/", l.codice)} lang={l.tag} hrefLang={l.tag}>
              {l.nome}
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
