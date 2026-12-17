/**
 * Segmento di lingua facoltativo (pacchetto P2, ANALISI-SITO §5.2): `/` e `/contatti` in italiano, `/en`, `/de/...`
 * nelle altre lingue. Le pagine di prima (`/flotta`, `/noleggio-auto`, legali...) sono rotte fisse e vincono su questo
 * segmento: continuano a rispondere agli stessi indirizzi.
 * - lingua sconosciuta (`/xx`) → 404;
 * - `/it/...` → 301 alla stessa pagina senza prefisso (l'italiano non ha prefisso).
 */
import { Outlet, createFileRoute, notFound, redirect, useRouterState } from "@tanstack/react-router";

import { testiDellaPagina } from "@/i18n/carica";
import { AvvisoProvider } from "@/components/sito/avviso";
import { BannerCookie } from "@/components/sito/banner-cookie";
import { NastroAnteprima } from "@/components/sito/nastro";
import { PaginaErrore } from "@/components/sito/pagina-errore";
import { Piede } from "@/components/sito/piede";
import { Testata } from "@/components/sito/testata";
import { WhatsappFisso } from "@/components/sito/whatsapp";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_COMUNI } from "@/i18n/gruppi";
import { eLingua, infoLingua, linguaDaParametro, percorsoSenzaLingua } from "@/i18n/lingue";

export const Route = createFileRoute("/{-$lang}")({
  beforeLoad: ({ params, location }) => {
    const lang = params.lang;
    if (lang === undefined) return;
    if (lang === "it") {
      throw redirect({
        href: percorsoSenzaLingua(location.pathname) + (location.searchStr ?? ""),
        statusCode: 301,
      });
    }
    if (!eLingua(lang)) throw notFound();
  },
  loader: ({ params }) => testiDellaPagina(linguaDaParametro(params.lang), CHIAVI_COMUNI),
  head: ({ params }) => ({
    meta: [{ property: "og:locale", content: infoLingua(linguaDaParametro(params.lang)).og }],
  }),
  component: LayoutLingua,
  // Pagina che manca dentro una lingua (es. /en/sedi/xxx): 404 con testata e piè della lingua.
  notFoundComponent: NonTrovata,
});

/**
 * Se è la lingua stessa a non esistere (es. /pagina-sbagliata) il guscio non c'è, perché i suoi testi non sono stati
 * caricati: la pagina mette almeno il logo.
 */
function NonTrovata() {
  const conGuscio = useRouterState({ select: (s) => s.matches.some((m) => m.routeId === "/{-$lang}" && m.loaderData !== undefined) });
  return <PaginaErrore tipo="404" conLogo={!conGuscio} />;
}

function LayoutLingua() {
  const { lang } = Route.useParams();
  const testi = Route.useLoaderData();
  return (
    <LinguaProvider lingua={linguaDaParametro(lang)} testi={testi}>
      <AvvisoProvider>
        <Guscio />
      </AvvisoProvider>
    </LinguaProvider>
  );
}

/** Guscio delle pagine nuove (P3): salto al contenuto, nastro dell'anteprima, testata, pagina, piè. */
function Guscio() {
  const { t } = useLingua();
  return (
    <div className="sito">
      <a className="salta" href="#contenuto">
        {t("salta")}
      </a>
      {/* (P7) Banner dei cookie nella lingua della pagina; quello di prima resta solo sulle pagine di prima.
          (16/12/2026) Primo nell'ordine della pagina, subito dopo il salto al contenuto: con la sola tastiera prima
          servivano 87 Tab per arrivarci. Sullo schermo non cambia niente (è fisso in basso). */}
      <BannerCookie />
      <NastroAnteprima />
      <Testata />
      <Outlet />
      <WhatsappFisso />
      <Piede />
    </div>
  );
}
