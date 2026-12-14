/**
 * Gestisci prenotazione senza account (pacchetto P6, `paginaGestisci` della demo): numero di prenotazione ed email.
 * Il sito chiama `POST /prenotazioni/cerca` del gestionale, che risponde sempre allo stesso modo (non si capisce se la
 * prenotazione esiste) e manda per email il link alla pagina della prenotazione (/prenotazione/$code?t=…).
 * Turnstile con la chiave pubblica di `/config` (lo verifica il gestionale); campo trappola; pagina noindex.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useId, useRef, useState, type FormEvent } from "react";

import { Turnstile } from "@/components/booking/turnstile";
import { AiutoBox } from "@/components/sito/blocchi";
import { Icona } from "@/components/sito/icona";
import { Errore, Riquadro, useTestoErrore } from "@/components/sito/percorso";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_GESTISCI } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import { werentCercaPrenotazione, type WConfig } from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/gestisci")({
  // (P8) Dall'area cliente si arriva con il numero già scritto (mai l'email nell'indirizzo: finirebbe nei registri).
  validateSearch: (s: Record<string, unknown>) =>
    typeof s["numero"] === "string" && /^[A-Za-z0-9-]{4,40}$/.test(s["numero"]) ? { numero: s["numero"] } : {},
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_GESTISCI),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/gestisci",
      lingua: loaderData.lingua,
      titolo: t("gestisci"),
      descrizione: t("sito.gestisci_cerca.descrizione"),
      privata: true,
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

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NUMERO = /^[A-Za-z0-9-]{4,40}$/;

function Contenuto({ config }: { config: WConfig | null }) {
  const { t, lingua, percorso } = useLingua();
  const testoErrore = useTestoErrore();
  const cerca = useServerFn(werentCercaPrenotazione);
  const id = useId();
  const pronti = Route.useSearch();
  const [numero, setNumero] = useState(pronti.numero ?? "");
  const [email, setEmail] = useState("");
  const [trappola, setTrappola] = useState("");
  const [gettone, setGettone] = useState<string | null>(null);
  const [giroTurnstile, setGiroTurnstile] = useState(0);
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [inviato, setInviato] = useState(false);
  const titolo = useRef<HTMLDivElement>(null);
  const siteKey = config?.turnstileSiteKey ?? null;

  const numeroOk = NUMERO.test(numero.trim());
  const emailOk = EMAIL.test(email.trim());
  const turnstileOk = !siteKey || Boolean(gettone);

  const invia = async (e: FormEvent) => {
    e.preventDefault();
    setProva(true);
    setErrore(null);
    if (!numeroOk || !emailOk || !turnstileOk || occupato) return;
    setOccupato(true);
    try {
      const r = await cerca({
        data: { code: numero.trim(), email: email.trim(), lang: lingua, turnstileToken: gettone, website: trappola || null },
      });
      if (r.ok) {
        setInviato(true);
        // Il fuoco va sul titolo del messaggio, così chi usa un lettore di schermo sente subito l'esito.
        requestAnimationFrame(() => titolo.current?.focus());
      } else {
        setErrore(testoErrore(r.code, r.message));
        // Un gettone vale una volta sola: dopo un errore si rifà la verifica.
        setGettone(null);
        setGiroTurnstile((n) => n + 1);
      }
    } catch {
      setErrore(t("sito.errori.generico"));
    } finally {
      setOccupato(false);
    }
  };

  const ricomincia = () => {
    setInviato(false);
    setNumero("");
    setEmail("");
    setProva(false);
    setGettone(null);
    setGiroTurnstile((n) => n + 1);
  };

  return (
    <main id="contenuto" tabIndex={-1}>
      <section className="testa-pagina testa-pagina--senza-foto" aria-labelledby="t-pagina">
        <div className="contenitore testa-pagina__dentro">
          <h1 id="t-pagina">{t("gestisci")}</h1>
          <p className="testa-pagina__sotto">{t("sito.gestisci_cerca.sotto")}</p>
        </div>
      </section>
      <div className="contenitore gestisci">
        {inviato ? (
          <div className="gestisci__esito" ref={titolo} tabIndex={-1}>
            <Riquadro segno="ok" titolo={t("sito.gestisci_cerca.inviato_t")} livello="h2" testo={t("sito.gestisci_cerca.inviato")}>
              <div className="esito__azioni">
                <button type="button" className="btn btn--bianco" onClick={ricomincia}>
                  {t("gestisciHTML.cerca_un_altra_prenotazione")}
                </button>
              </div>
            </Riquadro>
          </div>
        ) : (
          <form className="blocco gestisci__modulo" onSubmit={invia} noValidate aria-describedby={errore ? `${id}-errore` : undefined}>
            <div className="campi">
              <div className="campo">
                <label htmlFor={`${id}-numero`}>{t("paginaGestisci.numero_di_prenotazione")}</label>
                <input
                  id={`${id}-numero`}
                  value={numero}
                  maxLength={40}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  required
                  dir="ltr"
                  aria-invalid={(prova && !numeroOk) || undefined}
                  aria-describedby={`${id}-numero-aiuto`}
                  onChange={(e) => setNumero(e.target.value)}
                />
                <span className="campo__aiuto" id={`${id}-numero-aiuto`}>
                  {t("sito.gestisci_cerca.numero_aiuto")}
                </span>
              </div>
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
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            {/* Campo trappola: invisibile alle persone, un nome che i gestori di password non compilano. */}
            <div className="trappola" aria-hidden="true">
              <label htmlFor={`${id}-sito`}>Sito</label>
              <input id={`${id}-sito`} name="werent_hp_url" tabIndex={-1} autoComplete="off" value={trappola} onChange={(e) => setTrappola(e.target.value)} />
            </div>
            {siteKey ? (
              <Turnstile
                key={giroTurnstile}
                siteKey={siteKey}
                lang={lingua === "zh" ? "zh-cn" : lingua}
                onToken={setGettone}
                className="turnstile"
              />
            ) : null}
            {prova && (!numeroOk || !emailOk) ? (
              <p className="campo__errore" role="alert">
                {t("sito.gestisci_cerca.campi")}
              </p>
            ) : null}
            {prova && numeroOk && emailOk && !turnstileOk ? (
              <p className="campo__errore" role="alert">
                {t("sito.errori.turnstile_failed")}
              </p>
            ) : null}
            {errore ? (
              <div id={`${id}-errore`}>
                <Errore>{errore}</Errore>
              </div>
            ) : null}
            <button type="submit" className="btn btn--primario btn--grande" disabled={occupato} aria-disabled={occupato}>
              {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="posta" />}
              {t("sito.gestisci_cerca.invia")}
            </button>
            <p className="nota-piccola">
              <a href={percorso("/aiuto/cancellazione")}>{t("m_centro")}</a>
            </p>
          </form>
        )}
      </div>
      <AiutoBox />
    </main>
  );
}
