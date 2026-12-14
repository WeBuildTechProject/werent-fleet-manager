/**
 * Arrivo dal link dell'email dell'area riservata (gestionale, `member-area.ts`): `/area-riservata?accesso=<codice>`
 * (link chiesto dal sito) oppure `?attiva=<codice>` (benvenuto dopo il primo noleggio). Il codice vale una volta sola:
 * si scambia con la sessione solo quando la persona preme «Entra» (i programmi che controllano i link delle email
 * aprono la pagina ma non premono bottoni). Il codice non va nella misurazione: la pagina toglie il parametro
 * dall'indirizzo appena caricata. Pagina noindex.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

import { Icona } from "@/components/sito/icona";
import { Riquadro } from "@/components/sito/percorso";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { areaAttiva } from "@/lib/sito/area";
import { datiPagina } from "@/lib/sito/pagina";

const codice = (v: unknown) => (typeof v === "string" && v.length >= 20 && v.length <= 300 ? v : undefined);

export const Route = createFileRoute("/{-$lang}/area-riservata")({
  validateSearch: (s: Record<string, unknown>) => {
    const c = codice(s["accesso"]) ?? codice(s["attiva"]);
    return c ? { accesso: c } : {};
  },
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_AREA, false),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/area-riservata",
      lingua: loaderData.lingua,
      titolo: t("sito.area.entra_t"),
      descrizione: t("sito.area.entra_p"),
      privata: true,
    });
  },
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
  const { t, percorso } = useLingua();
  const { accesso } = Route.useSearch();
  const attiva = useServerFn(areaAttiva);
  // Il codice resta solo in memoria: l'indirizzo visibile (e quello che leggerebbe la misurazione) non lo contiene più.
  const [gettone] = useState(accesso ?? null);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<"invalid_link" | "altro" | null>(null);

  useEffect(() => {
    if (accesso) window.history.replaceState(null, "", window.location.pathname);
  }, [accesso]);

  const entra = async () => {
    if (!gettone || occupato) return;
    setOccupato(true);
    setErrore(null);
    try {
      const r = await attiva({ data: { token: gettone } });
      if (r.ok) {
        window.location.assign(percorso("/area"));
        return;
      }
      setErrore(r.code === "invalid_link" ? "invalid_link" : "altro");
    } catch {
      setErrore("altro");
    }
    setOccupato(false);
  };

  return (
    <main id="contenuto" tabIndex={-1}>
      <div className="contenitore gestisci">
        {!gettone || errore === "invalid_link" ? (
          <Riquadro segno="errore" titolo={t("sito.accedi.link_non_valido_t")} testo={t("sito.accedi.link_non_valido")}>
            <div className="esito__azioni">
              <a className="btn btn--bianco" href={percorso("/accedi")}>
                {t("sito.accedi.manda_link")}
              </a>
            </div>
          </Riquadro>
        ) : (
          <Riquadro segno="ok" titolo={t("sito.area.entra_t")} testo={t("sito.area.entra_p")}>
            {errore === "altro" ? (
              <p role="alert" className="campo__errore" style={{ color: "inherit" }}>
                {t("sito.area.non_raggiungibile")}
              </p>
            ) : null}
            <div className="esito__azioni">
              <button type="button" className="btn btn--bianco btn--grande" onClick={entra} disabled={occupato} aria-disabled={occupato}>
                {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="utente" />}
                {t("sito.area.entra")}
              </button>
            </div>
          </Riquadro>
        )}
      </div>
    </main>
  );
}
