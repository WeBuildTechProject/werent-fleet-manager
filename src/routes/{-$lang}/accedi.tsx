/**
 * Accedi (pacchetto P8, `paginaAccedi` della demo). Decisione del responsabile del 14/12/2026 per l'accesso: codice via
 * email, password e passkey; Google quando servirà; niente Apple.
 * Oggi il gestionale ha solo il link di accesso per email (area WeRent First, `POST /member/access`): è l'unico modo
 * attivo. Codice di 6 cifre, password, passkey e Google sono «in arrivo» con il contratto dell'API che manca
 * (docs/differenze-demo-gestionale.md, P8). Risposta sempre uguale: non si capisce se l'email ha un account.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { InArrivo, useMe } from "@/components/sito/area";
import { AiutoBox } from "@/components/sito/blocchi";
import { Icona } from "@/components/sito/icona";
import { Riquadro } from "@/components/sito/percorso";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { areaChiediAccesso } from "@/lib/sito/area";
import { datiPagina } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/accedi")({
  validateSearch: (s: Record<string, unknown>) => ({
    ...(s["errore"] === "link" ? { errore: "link" as const } : {}),
    ...(s["uscito"] === "1" || s["uscito"] === 1 ? { uscito: 1 as const } : {}),
  }),
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_AREA, false),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/accedi",
      lingua: loaderData.lingua,
      titolo: t("sito.accedi.titolo"),
      descrizione: t("sito.accedi.sotto"),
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

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Contenuto() {
  const { t, lingua, percorso } = useLingua();
  const { errore: erroreLink, uscito } = Route.useSearch();
  const chiedi = useServerFn(areaChiediAccesso);
  const me = useMe();
  const id = useId();
  const [email, setEmail] = useState("");
  const [trappola, setTrappola] = useState("");
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [inviato, setInviato] = useState(false);
  const esito = useRef<HTMLDivElement>(null);
  const emailOk = EMAIL.test(email.trim());

  // Già dentro (cookie valido): si va alla propria area. Non dopo «Esci».
  useEffect(() => {
    if (!uscito && me.data?.ok) window.location.replace(percorso("/area"));
  }, [me.data, uscito, percorso]);

  const invia = async (e: FormEvent) => {
    e.preventDefault();
    setProva(true);
    setErrore(null);
    if (!emailOk || occupato) return;
    setOccupato(true);
    try {
      const r = await chiedi({ data: { email: email.trim(), lang: lingua, website: trappola || null } });
      if (r.ok) {
        setInviato(true);
        requestAnimationFrame(() => esito.current?.focus());
      } else setErrore(t(r.code === "too_many_requests" ? "sito.errori.too_many_requests" : r.code === "invalid" ? "sito.accedi.email_non_valida" : "sito.area.non_raggiungibile"));
    } catch {
      setErrore(t("sito.area.non_raggiungibile"));
    } finally {
      setOccupato(false);
    }
  };

  return (
    <main id="contenuto" tabIndex={-1}>
      <section className="testa-pagina testa-pagina--senza-foto" aria-labelledby="t-pagina">
        <div className="contenitore testa-pagina__dentro">
          <h1 id="t-pagina">{t("sito.accedi.titolo")}</h1>
          <p className="testa-pagina__sotto">{t("sito.accedi.sotto")}</p>
        </div>
      </section>
      <div className="contenitore accedi">
        <div className="accedi__box">
          {uscito ? (
            <p className="avviso-riga" role="status">
              <Icona nome="check" />
              <span>{t("sito.accedi.uscito")}</span>
            </p>
          ) : null}
          {erroreLink ? (
            <p className="avviso-riga avviso-riga--errore" role="alert">
              <Icona nome="info" />
              <span>{t("sito.accedi.link_non_valido")}</span>
            </p>
          ) : null}
          {inviato ? (
            <div ref={esito} tabIndex={-1}>
              <Riquadro segno="ok" livello="h2" titolo={t("sito.accedi.inviato_t")} testo={t("sito.accedi.inviato")}>
                <div className="esito__azioni">
                  <button type="button" className="btn btn--bianco" onClick={() => setInviato(false)}>
                    {t("sito.accedi.altra_email")}
                  </button>
                </div>
              </Riquadro>
            </div>
          ) : (
            <form className="blocco" onSubmit={invia} noValidate>
              <h2 className="accedi__h2">{t("sito.accedi.link_t")}</h2>
              <p>{t("sito.accedi.link_p")}</p>
              <div className="campo">
                <label htmlFor={`${id}-email`}>{t("sito.prenota.email")}</label>
                <input
                  id={`${id}-email`}
                  type="email"
                  value={email}
                  maxLength={200}
                  autoComplete="email"
                  required
                  dir="ltr"
                  aria-invalid={(prova && !emailOk) || undefined}
                  aria-describedby={prova && !emailOk ? `${id}-errore` : undefined}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {prova && !emailOk ? (
                  <span className="campo__errore" id={`${id}-errore`} role="alert">
                    {t("sito.accedi.email_non_valida")}
                  </span>
                ) : null}
              </div>
              <div className="trappola" aria-hidden="true">
                <label htmlFor={`${id}-sito`}>Sito</label>
                <input id={`${id}-sito`} name="werent_hp_url" tabIndex={-1} autoComplete="off" value={trappola} onChange={(e) => setTrappola(e.target.value)} />
              </div>
              {errore ? (
                <p className="campo__errore" role="alert">
                  {errore}
                </p>
              ) : null}
              <button type="submit" className="btn btn--primario btn--grande" disabled={occupato} aria-disabled={occupato}>
                {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="posta" />}
                {t("sito.accedi.manda_link")}
              </button>
              <p className="nota-piccola">{t("sito.accedi.chi_ha_account")}</p>
            </form>
          )}
        </div>
        <div className="accedi__lato">
          <h2 className="accedi__h2">{t("sito.accedi.altri_t")}</h2>
          <div className="area-griglia">
            <InArrivo titolo={t("sito.accedi.codice_t")} testo={t("sito.accedi.codice_p")} />
            <InArrivo titolo={t("sito.accedi.password_t")} testo={t("sito.accedi.password_p")} />
            <InArrivo titolo={t("sito.accedi.passkey_t")} testo={t("sito.accedi.passkey_p")} />
            <InArrivo titolo={t("sito.accedi.google_t")} testo={t("sito.accedi.google_p")} />
          </div>
          <p className="nota-piccola" style={{ marginTop: 16 }}>
            {t("sito.accedi.nuovo")} <a href={percorso("/registrati")}>{t("sito.accedi.registrati")}</a> ·{" "}
            <a href={percorso("/gestisci")}>{t("gestisci")}</a>
          </p>
        </div>
      </div>
      <AiutoBox />
    </main>
  );
}
