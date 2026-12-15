/**
 * Area cliente, panoramica (pacchetto P8, scheda «prenota» della demo): saluto, livello WeRent First e prossimo
 * noleggio con sede, categoria e check-in online se aperto, solo dal gestionale (`/member/me`, `/member/rentals`,
 * 1.0.259). Senza sessione: rimando all'accesso.
 */
import { createFileRoute } from "@tanstack/react-router";

import { ConSessione, NonRaggiungibile, TestaArea, useHrefLink, useMe, useNoleggi } from "@/components/sito/area";
import { Prodotto, Sezione } from "@/components/sito/blocchi";
import { Icona } from "@/components/sito/icona";
import { Ricerca } from "@/components/sito/ricerca";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { gruppoNoleggio, noleggiFatti } from "@/lib/sito/area";
import { istante } from "@/lib/sito/formati";
import { paginaPrivata } from "@/lib/sito/pagina";
import type { WConfig } from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/area/")({
  ...paginaPrivata("/area", "sito.area.scheda.panoramica", CHIAVI_AREA, true),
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
  const me = useMe();
  const nome = me.data?.ok ? me.data.data.name.split(" ")[0] : "";
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaArea scheda="panoramica" titolo={nome ? t("sito.area.ciao", { nome }) : t("sito.area.la_tua_area")} sotto={t("sito.area.sotto")}>
        {me.data?.ok ? <Numeri /> : null}
      </TestaArea>
      <div className="contenitore area-corpo">
        <ConSessione>
          <section className="area-ricerca" aria-labelledby="t-cerca">
            <h2 id="t-cerca" className="area-h2">{t("sito.area.prenota_t")}</h2>
            <Ricerca config={config} />
          </section>
          <Panoramica />
        </ConSessione>
      </div>
      <Sezione id="t-modi" titolo={t("altriModiHTML.altri_modi_di_noleggiare_con")} variante="grigia">
        <div className="prodotti">
          <Prodotto href={percorso("/furgoni")} foto="furgone-trasloco" titolo={t("altriModiHTML.noleggio_furgoni")} riga={t("altriModiHTML.per_traslochi_consegne_e_lavoro")} pulsante={t("altriModiHTML.vedi_i_furgoni")} />
          <Prodotto href={percorso("/mensile")} foto="mensile-crossover" titolo={t("altriModiHTML.noleggio_mensile")} riga={t("sito.home.mensile_riga")} pulsante={t("altriModiHTML.scopri_il_mensile")} />
          <Prodotto href={percorso("/aziende")} foto="az-trasferte" titolo="WeRent Business" riga={t("sito.home.aziende_riga")} pulsante={t("altriModiHTML.scopri_business")} />
        </div>
      </Sezione>
    </main>
  );
}

/** Riquadri numerici della testata (demo): noleggi, giorni dell'anno e livello, solo dal gestionale. */
function Numeri() {
  const { t, info } = useLingua();
  const me = useMe();
  const q = useNoleggi();
  const dati = me.data?.ok ? me.data.data : null;
  if (!dati) return null;
  const n = (x: number) => new Intl.NumberFormat(info.locale).format(x);
  return (
    <dl className="area-numeri">
      {q.data?.ok ? (
        <div>
          <dt>{t("sito.area.n_noleggi")}</dt>
          <dd>{n(noleggiFatti(q.data.data))}</dd>
        </div>
      ) : null}
      <div>
        <dt>{t("sito.area.n_giorni")}</dt>
        <dd>{n(dati.daysThisYear ?? 0)}</dd>
      </div>
      {dati.label ? (
        <div>
          <dt>WeRent First</dt>
          <dd>{dati.label}</dd>
        </div>
      ) : null}
    </dl>
  );
}

function Panoramica() {
  const { t, info, percorso } = useLingua();
  const me = useMe();
  const q = useNoleggi();
  const href = useHrefLink();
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
              {prossimo.categoryName ? (
                <>
                  <dt>{t("sito.area.categoria")}</dt>
                  <dd>{prossimo.categoryName}</dd>
                </>
              ) : null}
              <dt>{t("ritiro")}</dt>
              <dd>
                {istante(prossimo.pickupAt, info.locale)}
                {prossimo.pickupBranchName ? ` · ${prossimo.pickupBranchName}` : ""}
              </dd>
              <dt>{t("riconsegna")}</dt>
              <dd>
                {istante(prossimo.returnAt, info.locale)}
                {prossimo.returnBranchName ? ` · ${prossimo.returnBranchName}` : ""}
              </dd>
            </dl>
            <p className="area-azioni">
              {prossimo.checkin ? (
                <a className="btn btn--primario" href={href(prossimo.checkin, "checkin")}>
                  <Icona nome="checkin" />
                  {t("sito.area.fai_checkin")}
                </a>
              ) : null}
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
