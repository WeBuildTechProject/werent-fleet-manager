/**
 * Area cliente, «Le mie prenotazioni» (pacchetto P8): elenco dal gestionale (`GET /member/rentals`: numero, stato,
 * ritiro, riconsegna, totale, giorni), diviso in prossime, passate e annullate secondo lo STATO del gestionale.
 * Sede, auto e link di gestione non sono nell'API: «Gestisci» porta alla pagina con numero ed email già scritti.
 */
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { ConSessione, NonRaggiungibile, TestaArea } from "@/components/sito/area";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { areaNoleggi, gruppoNoleggio, type AreaNoleggio } from "@/lib/sito/area";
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
  const leggi = useServerFn(areaNoleggi);
  const q = useQuery({ queryKey: ["area-noleggi"], queryFn: () => leggi(), retry: 0 });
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
  const gestisci = `${percorso("/gestisci")}?numero=${encodeURIComponent(r.code)}`;
  return (
    <li className="carta area-riga">
      <div className="area-riga__testa">
        <strong dir="ltr">{r.code}</strong>
        <span className="stato">{t(`sito.area.stato.${r.status}`) || r.status}</span>
      </div>
      <dl className="orari">
        <dt>{t("ritiro")}</dt>
        <dd>{istante(r.pickupAt, info.locale)}</dd>
        <dt>{t("riconsegna")}</dt>
        <dd>{istante(r.returnAt, info.locale)}</dd>
        {typeof r.totalCents === "number" ? (
          <>
            <dt>{t("riepilogoHTML.totale")}</dt>
            <dd>{euro(r.totalCents, info.locale)}</dd>
          </>
        ) : null}
      </dl>
      {gruppoNoleggio(r.status) === "prossimi" ? (
        <p style={{ marginTop: 10 }}>
          <a className="btn btn--contorno" href={gestisci}>
            {t("gestisci")}
          </a>
        </p>
      ) : null}
    </li>
  );
}
