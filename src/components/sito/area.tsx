/**
 * Pezzi comuni dell'area cliente (pacchetto P8, `paginaArea` della demo): testata con le schede, uscita, riquadro
 * «in arrivo» per le funzioni che il gestionale non ha ancora, avviso di accesso scaduto. I dati arrivano solo dal
 * gestionale (src/lib/sito/area.ts): nessun dato di prova scritto nella pagina.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type ReactNode } from "react";

import { useLingua } from "@/i18n/contesto";
import { areaEsci, areaMe } from "@/lib/sito/area";

import { Icona } from "./icona";

export const SCHEDE_AREA = [
  { voce: "panoramica", href: "/area" },
  { voce: "prenotazioni", href: "/area/prenotazioni" },
  { voce: "profilo", href: "/area/profilo" },
  { voce: "documenti", href: "/area/documenti" },
] as const;
export type SchedaArea = (typeof SCHEDE_AREA)[number]["voce"];

/** Dati del cliente collegato (`GET /member/me`), condivisi tra le schede. */
export function useMe() {
  const leggi = useServerFn(areaMe);
  return useQuery({
    queryKey: ["area-me"],
    queryFn: async () => leggi(),
    staleTime: 60_000,
    retry: 0,
  });
}

export function TestaArea({ scheda, titolo, sotto }: { scheda: SchedaArea; titolo: string; sotto?: string }) {
  const { t, percorso } = useLingua();
  const esci = useServerFn(areaEsci);
  const qc = useQueryClient();
  const [uscendo, setUscendo] = useState(false);
  const vai = async () => {
    setUscendo(true);
    try {
      await esci();
    } finally {
      qc.removeQueries({ queryKey: ["area-me"] });
      window.location.assign(percorso("/accedi?uscito=1"));
    }
  };
  return (
    <>
      <section className="testa-pagina testa-pagina--senza-foto area-testa" aria-labelledby="t-pagina">
        <div className="contenitore testa-pagina__dentro">
          <p className="legale-occhiello">{t("sito.area.la_tua_area")}</p>
          <h1 id="t-pagina">{titolo}</h1>
          {sotto ? <p className="testa-pagina__sotto">{sotto}</p> : null}
        </div>
      </section>
      <nav className="area-schede" aria-label={t("sito.area.la_tua_area")}>
        <div className="contenitore area-schede__dentro">
          {SCHEDE_AREA.map((s) => (
            <a key={s.voce} href={percorso(s.href)} className={s.voce === scheda ? "attivo" : undefined} aria-current={s.voce === scheda ? "page" : undefined}>
              {t(`sito.area.scheda.${s.voce}`)}
            </a>
          ))}
          <button type="button" className="area-esci" onClick={vai} disabled={uscendo}>
            <Icona nome="esci" />
            {t("sito.area.esci")}
          </button>
        </div>
      </nav>
    </>
  );
}

/** Funzione che il gestionale non ha ancora: riquadro con «In arrivo», mai un modulo finto. */
export function InArrivo({ titolo, testo, children, livello = "h3" }: { titolo: string; testo: string; children?: ReactNode; livello?: "h2" | "h3" }) {
  const { t } = useLingua();
  const H = livello;
  return (
    <div className="carta area-arrivo">
      <span className="bollo bollo--chiaro">{t("in_arrivo")}</span>
      <H>{titolo}</H>
      <p>{testo}</p>
      {children}
    </div>
  );
}

/** Sessione mancante o scaduta: si rientra dal link per email. */
export function AccessoScaduto() {
  const { t, percorso } = useLingua();
  return (
    <div className="avviso-riga" role="status">
      <Icona nome="lucchetto" />
      <div style={{ display: "grid", gap: 10 }}>
        <p>{t("sito.area.scaduto")}</p>
        <p>
          <a className="btn btn--primario" href={percorso("/accedi")}>
            {t("sito.area.vai_accedi")}
          </a>
        </p>
      </div>
    </div>
  );
}

export function NonRaggiungibile() {
  const { t } = useLingua();
  return (
    <div className="avviso-riga avviso-riga--errore" role="alert">
      <Icona nome="info" />
      <p>{t("sito.area.non_raggiungibile")}</p>
    </div>
  );
}

/** Contenuto di una scheda: controlla la sessione prima di mostrare i dati. */
export function ConSessione({ children }: { children: ReactNode }) {
  const { t } = useLingua();
  const me = useMe();
  if (me.isPending)
    return (
      <p className="nota-piccola" role="status">
        {t("sito.area.caricamento")}
      </p>
    );
  if (!me.data || !me.data.ok) return me.data && me.data.code === "member_auth" ? <AccessoScaduto /> : <NonRaggiungibile />;
  return <>{children}</>;
}
