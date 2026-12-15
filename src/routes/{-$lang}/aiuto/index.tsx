/**
 * Centro aiuto (pacchetto P7, `paginaAiuto` della demo): ricerca mentre si scrive, 9 categorie, articoli più letti e
 * riquadro «Non hai trovato la risposta?». Testi e regole: src/lib/sito/aiuto.ts (numeri solo da `/config`).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useId } from "react";

import { CampoAiuto, GrigliaCategorie, RisultatiAiuto, hrefArticolo, useRicercaAiuto } from "@/components/sito/aiuto";
import { FotoLarga } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AIUTO } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { POPOLARI, RAPIDI, chiaveTitolo } from "@/lib/sito/aiuto";
import { datiPagina } from "@/lib/sito/pagina";
import type { WConfig } from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/aiuto/")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_AIUTO),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/aiuto",
      lingua: loaderData.lingua,
      titolo: t("paginaAiuto.centro_aiuto"),
      descrizione: t("aggiornaMeta.centro_aiuto_werent_risposte_su"),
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
  const { q, setQ, risultati } = useRicercaAiuto(config);
  const id = useId();
  // Parole arrivate dal riquadro «Centro aiuto» delle vetrine (`/aiuto?q=…`): si leggono dopo il montaggio, così il
  // primo disegno è uguale a quello del server.
  useEffect(() => {
    const chieste = new URLSearchParams(window.location.search).get("q");
    if (chieste) setQ(chieste.slice(0, 120));
  }, [setQ]);
  const cercando = q.trim() !== "";
  return (
    <main id="contenuto" tabIndex={-1} className="aiuto-pagina">
      <section className="testa-pagina aiuto-testa" aria-labelledby="t-pagina">
        <div className="testa-pagina__foto" aria-hidden="true">
          <FotoLarga nome="aiuto-banco" />
        </div>
        <div className="contenitore testa-pagina__dentro">
          <h1 id="t-pagina">{t("paginaAiuto.centro_aiuto")}</h1>
          <p className="testa-pagina__sotto">{t("paginaAiuto.risposte_su_prenotazione_ritiro_pagament")}</p>
          <CampoAiuto q={q} setQ={setQ} idRisultati={`${id}-risultati`} />
          <p className="aiuto-rapidi">
            <span>{t("paginaAiuto.piu_cercati")}</span>
            {RAPIDI.map((a) => (
              <a key={a} href={percorso(hrefArticolo(a))}>
                {t(chiaveTitolo(a))}
              </a>
            ))}
          </p>
        </div>
      </section>
      <div className="aiuto-corpo">
        <div className="contenitore">
          <div id={`${id}-risultati`}>
            <RisultatiAiuto q={q} risultati={risultati} onAzzera={() => setQ("")} />
          </div>
          {cercando ? null : (
            <>
              <h2 className="aiuto-titolo">{t("paginaAiuto.scegli_l_argomento")}</h2>
              <GrigliaCategorie />
              <h2 className="aiuto-titolo">{t("paginaAiuto.i_piu_letti")}</h2>
              <ul className="aiuto-lista">
                {POPOLARI.map((a) => (
                  <li key={a}>
                    <a href={percorso(hrefArticolo(a))}>
                      <span>{t(chiaveTitolo(a))}</span>
                      <Icona nome="dx" />
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="aiuto-box aiuto-box--fondo">
            <div>
              <h2>{t("paginaAiuto.non_hai_trovato_la_risposta")}</h2>
              <p>{t("paginaAiuto.ogni_sede_risponde_al_telefono")}</p>
            </div>
            <div className="aiuto-box__azioni">
              <a className="btn btn--primario" href={percorso("/contatti")}>
                <Icona nome="tel" />
                {t("m_contatti")}
              </a>
              <a className="btn btn--contorno" href={`mailto:${company.email}`}>
                <Icona nome="posta" />
                {company.email}
              </a>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
