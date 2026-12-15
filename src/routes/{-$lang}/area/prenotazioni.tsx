/**
 * Area cliente, «Le mie prenotazioni» (pacchetto P8): elenco dal gestionale (`GET /member/rentals?lang=`, 1.0.259:
 * numero, stato, ritiro e riconsegna con le sedi, categoria nella lingua, totale, link «Gestisci» e del check-in a tempo),
 * diviso in prossime, passate e annullate secondo lo STATO del gestionale. Niente link per le prenotazioni dei broker o
 * finite da più di 30 giorni: lì resta la pagina «Gestisci prenotazione» con numero ed email.
 */
import { createFileRoute } from "@tanstack/react-router";

import { ConSessione, NonRaggiungibile, TestaArea, useHrefLink, useNoleggi } from "@/components/sito/area";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { gruppoNoleggio, type AreaNoleggio } from "@/lib/sito/area";
import { euro, istante } from "@/lib/sito/formati";
import { paginaPrivata } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/area/prenotazioni")({
  ...paginaPrivata("/area/prenotazioni", "sito.area.scheda.prenotazioni", CHIAVI_AREA),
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
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaArea scheda="prenotazioni" titolo={t("sito.area.scheda.prenotazioni")} sotto={t("sito.area.prenotazioni_sotto")} />
      <div className="contenitore area-corpo">
        <ConSessione>
          <Elenco />
        </ConSessione>
      </div>
    </main>
  );
}

const GRUPPI = ["prossimi", "passati", "annullati"] as const;

function Elenco() {
  const { t, percorso } = useLingua();
  const q = useNoleggi();
  if (q.isPending) return <p className="nota-piccola">{t("sito.area.caricamento")}</p>;
  if (!q.data || !q.data.ok) return <NonRaggiungibile />;
  const tutti = q.data.data;
  if (!tutti.length)
    return (
      <div className="carta">
        <p>{t("sito.area.nessuna_prenotazione")}</p>
        <p style={{ marginTop: 12 }}>
          <a className="btn btn--primario" href={percorso("/")}>
            {t("sito.comune.prenota")}
          </a>
        </p>
      </div>
    );
  return (
    <>
      {GRUPPI.map((g) => {
        const voci = tutti.filter((r) => gruppoNoleggio(r.status) === g);
        if (!voci.length) return null;
        return (
          <section key={g} className="area-gruppo" aria-labelledby={`t-${g}`}>
            <h2 id={`t-${g}`} className="area-h2">
              {t(`sito.area.gruppo.${g}`)} <span className="area-conta">{voci.length}</span>
            </h2>
            <ul className="area-elenco">
              {voci.map((r) => (
                <Riga key={r.code} r={r} />
              ))}
            </ul>
          </section>
        );
      })}
      <p className="nota-piccola">{t("sito.area.prenotazioni_nota")}</p>
    </>
  );
}

function Riga({ r }: { r: AreaNoleggio }) {
  const { t, info, percorso } = useLingua();
  const href = useHrefLink();
  // Senza link a tempo (broker, prenotazioni vecchie): la ricerca con numero ed email.
  const gestisci = r.gestisci ? href(r.gestisci, "prenotazione") : `${percorso("/gestisci")}?numero=${encodeURIComponent(r.code)}`;
  const diversa = r.returnBranchName && r.returnBranchName !== r.pickupBranchName;
  return (
    <li className="carta area-riga">
      <div className="area-riga__testa">
        <strong dir="ltr">{r.code}</strong>
        <span className="stato">{t(`sito.area.stato.${r.status}`) || r.status}</span>
        {r.categoryName ? <span className="nota-piccola">{r.categoryName}</span> : null}
      </div>
      <dl className="orari">
        <dt>{t("ritiro")}</dt>
        <dd>
          {istante(r.pickupAt, info.locale)}
          {r.pickupBranchName ? <span className="area-sede">{r.pickupBranchName}</span> : null}
        </dd>
        <dt>{t("riconsegna")}</dt>
        <dd>
          {istante(r.returnAt, info.locale)}
          {diversa ? <span className="area-sede">{r.returnBranchName}</span> : null}
        </dd>
        {typeof r.totalCents === "number" ? (
          <>
            <dt>{t("riepilogoHTML.totale")}</dt>
            <dd>{euro(r.totalCents, info.locale)}</dd>
          </>
        ) : null}
      </dl>
      {r.gestisci || r.checkin || gruppoNoleggio(r.status) === "prossimi" ? (
        <p className="area-azioni">
          {r.checkin ? (
            <a className="btn btn--primario" href={href(r.checkin, "checkin")}>
              <Icona nome="checkin" />
              {t("sito.area.fai_checkin")}
            </a>
          ) : null}
          <a className="btn btn--contorno" href={gestisci}>
            {t("gestisci")}
          </a>
        </p>
      ) : null}
    </li>
  );
}
