/**
 * Area cliente, panoramica (pacchetto P8, scheda «prenota» della demo): saluto, livello WeRent First e prossimo
 * noleggio, solo dal gestionale (`/member/me`, `/member/rentals`). Senza sessione: rimando all'accesso.
 */
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { ConSessione, NonRaggiungibile, TestaArea, useMe } from "@/components/sito/area";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { areaNoleggi, gruppoNoleggio } from "@/lib/sito/area";
import { istante } from "@/lib/sito/formati";
import { paginaPrivata } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/area/")({
  ...paginaPrivata("/area", "sito.area.scheda.panoramica", CHIAVI_AREA),
  component: Pagina,
});

function Pagina() {
  const { lingua, testi } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto />
    </LinguaProvider>
  );
}

function Contenuto() {
  const { t } = useLingua();
  const me = useMe();
  const nome = me.data?.ok ? me.data.data.name.split(" ")[0] : "";
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaArea scheda="panoramica" titolo={nome ? t("sito.area.ciao", { nome }) : t("sito.area.la_tua_area")} sotto={t("sito.area.sotto")} />
      <div className="contenitore area-corpo">
        <ConSessione>
          <Panoramica />
        </ConSessione>
      </div>
    </main>
  );
}

function Panoramica() {
  const { t, info, percorso } = useLingua();
  const me = useMe();
  const leggi = useServerFn(areaNoleggi);
  const q = useQuery({ queryKey: ["area-noleggi"], queryFn: () => leggi(), retry: 0 });
  const dati = me.data?.ok ? me.data.data : null;
  const prossimi = q.data?.ok ? q.data.data.filter((r) => gruppoNoleggio(r.status) === "prossimi").sort((a, b) => a.pickupAt.localeCompare(b.pickupAt)) : [];
  const prossimo = prossimi[0];
  return (
    <div className="area-griglia">
      <section className="carta" aria-labelledby="t-prossimo">
        <h2 id="t-prossimo" className="area-h2">{t("sito.area.prossimo_t")}</h2>
        {q.isPending ? (
          <p className="nota-piccola">{t("sito.area.caricamento")}</p>
        ) : q.data && !q.data.ok ? (
          <NonRaggiungibile />
        ) : prossimo ? (
          <>
            <p className="area-codice" dir="ltr">{prossimo.code}</p>
            <dl className="orari">
              <dt>{t("ritiro")}</dt>
              <dd>{istante(prossimo.pickupAt, info.locale)}</dd>
              <dt>{t("riconsegna")}</dt>
              <dd>{istante(prossimo.returnAt, info.locale)}</dd>
            </dl>
            <p style={{ marginTop: 12 }}>
              <a className="btn btn--contorno" href={percorso("/area/prenotazioni")}>
                {t("sito.area.scheda.prenotazioni")}
                <Icona nome="freccia" />
              </a>
            </p>
          </>
        ) : (
          <>
            <p>{t("sito.area.nessun_prossimo")}</p>
            <p style={{ marginTop: 12 }}>
              <a className="btn btn--primario" href={percorso("/")}>
                {t("sito.comune.prenota")}
              </a>
            </p>
          </>
        )}
      </section>
      <section className="carta" aria-labelledby="t-first">
        <h2 id="t-first" className="area-h2">WeRent First</h2>
        {dati?.label ? <p className="area-livello">{dati.label}</p> : <p>{t("sito.area.first_nessuno")}</p>}
        {dati ? (
          <p className="nota-piccola">
            {t("sito.area.first_giorni", { giorni: new Intl.NumberFormat(info.locale).format(dati.daysThisYear ?? 0) })}
          </p>
        ) : null}
        <p style={{ marginTop: 12 }}>
          <a href={percorso("/first")}>{t("sito.home.first_btn")}</a>
        </p>
      </section>
      <section className="carta" aria-labelledby="t-scorciatoie">
        <h2 id="t-scorciatoie" className="area-h2">{t("sito.area.scorciatoie_t")}</h2>
        <ul className="area-link">
          <li>
            <a href={percorso("/area/profilo")}>
              <Icona nome="utente" />
              {t("sito.area.scheda.profilo")}
            </a>
          </li>
          <li>
            <a href={percorso("/area/documenti")}>
              <Icona nome="fattura" />
              {t("sito.area.scheda.documenti")}
            </a>
          </li>
          <li>
            <a href={percorso("/gestisci")}>
              <Icona nome="doc" />
              {t("gestisci")}
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}
