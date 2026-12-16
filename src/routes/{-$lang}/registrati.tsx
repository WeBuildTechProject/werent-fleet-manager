/**
 * Registrazione (pacchetto P8) collegata al gestionale 1.0.259 (API-SITO §3quinquies punto 4): nome, cognome, email,
 * presa visione della privacy (obbligatoria) e consenso alle offerte (facoltativo, mai preselezionato), Turnstile e
 * campo trappola → `POST /member/registrazione` (risposta sempre uguale) → codice di 6 cifre via email →
 * `POST /member/registrazione/verifica`. Il cliente nasce solo alla verifica; se l'email è già di un cliente arriva un
 * codice di accesso e si entra nella scheda che c'è (niente doppioni). Con la chiave dell'anteprima nessuna scheda.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useId, useRef, useState, type FormEvent } from "react";

import { Turnstile } from "@/components/booking/turnstile";
import { CampoCodice, useErroreArea } from "@/components/sito/area";
import { AiutoBox, TestaPagina } from "@/components/sito/blocchi";
import { ErroreCampo, fuocoSulPrimoErrore } from "@/components/sito/errore-campo";
import { Icona } from "@/components/sito/icona";
import { Riquadro } from "@/components/sito/percorso";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { CONSENSO_MARKETING_ATTIVO } from "@/lib/sito/consenso-marketing";
import { areaRegistrati, areaRegistratiVerifica, emailValida } from "@/lib/sito/area";
import { codiceEccezione } from "@/lib/sito/chiamate";
import { datiPagina } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/registrati")({
  // Il catalogo serve solo per la chiave pubblica di Turnstile.
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_AREA, true),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/registrati",
      lingua: loaderData.lingua,
      titolo: t("sito.registrati.titolo"),
      descrizione: t("sito.registrati.sotto"),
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
  const { t, lingua, percorso } = useLingua();
  const { config } = Route.useLoaderData();
  const id = useId();
  const registra = useServerFn(areaRegistrati);
  const verifica = useServerFn(areaRegistratiVerifica);
  const testoErrore = useErroreArea();
  const siteKey = config?.turnstileSiteKey ?? null;
  const [nome, setNome] = useState("");
  const [cognome, setCognome] = useState("");
  const [email, setEmail] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [offerte, setOfferte] = useState(false);
  const [trappola, setTrappola] = useState("");
  const [gettone, setGettone] = useState<string | null>(null);
  const [giro, setGiro] = useState(0);
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [inviato, setInviato] = useState(false);
  const [codice, setCodice] = useState("");
  const [esitoProva, setEsitoProva] = useState(false);
  const passo2 = useRef<HTMLDivElement>(null);

  const sbagliati = {
    nome: !nome.trim(),
    cognome: !cognome.trim(),
    email: !emailValida(email),
  };
  const nuovoGettone = () => {
    setGettone(null);
    setGiro((n) => n + 1);
  };

  const manda = async (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();
    setProva(true);
    setErrore(null);
    // (controllo di qualità del 16/12/2026, n. 14) Fuoco sul primo campo sbagliato.
    if (sbagliati.nome || sbagliati.cognome || sbagliati.email || !privacy) fuocoSulPrimoErrore(e?.currentTarget);
    if (sbagliati.nome || sbagliati.cognome || sbagliati.email || !privacy || occupato) return;
    if (siteKey && !gettone) return setErrore(testoErrore("turnstile_failed"));
    setOccupato(true);
    try {
      const r = await registra({
        data: { email: email.trim(), firstName: nome.trim(), lastName: cognome.trim(), lang: lingua, acceptPrivacy: true, marketingConsent: offerte, turnstileToken: gettone, website: trappola || null },
      });
      if (r.ok) {
        setInviato(true);
        requestAnimationFrame(() => passo2.current?.focus());
      } else setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setOccupato(false);
      nuovoGettone();
    }
  };

  const conferma = async (e: FormEvent) => {
    e.preventDefault();
    setErrore(null);
    if (!/^\d{6}$/.test(codice)) return setErrore(testoErrore("invalid_code"));
    setOccupato(true);
    try {
      const r = await verifica({ data: { email: email.trim(), code: codice } });
      if (r.ok && r.data.entrato) {
        window.location.assign(percorso("/area"));
        return;
      }
      if (r.ok && r.data.siteTest) setEsitoProva(true);
      else setErrore(testoErrore(r.ok ? "unreachable" : r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    }
    setOccupato(false);
  };

  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaPagina foto="accedi-tech" titolo={t("sito.registrati.titolo")} sotto={t("sito.registrati.sotto")} />
      <div className="contenitore accedi">
        <div className="accedi__box">
          {esitoProva ? (
            <Riquadro segno="ok" livello="h2" titolo={t("sito.registrati.prova_t")} testo={t("sito.registrati.prova_p")} />
          ) : inviato ? (
            <div ref={passo2} tabIndex={-1} className="blocco">
              <h2 className="accedi__h2">{t("sito.accedi.codice_inviato_t")}</h2>
              <p>{t("sito.registrati.codice_inviato", { email: email.trim() })}</p>
              <form onSubmit={conferma} noValidate className="accedi__modulo">
                <CampoCodice id={`${id}-codice`} valore={codice} cambia={setCodice} sbagliato={Boolean(errore)} />
                {errore ? (
                  <p className="campo__errore" role="alert">
                    {errore}
                  </p>
                ) : null}
                <button type="submit" className="btn btn--primario btn--grande" disabled={occupato} aria-disabled={occupato}>
                  {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="check" />}
                  {t("sito.registrati.conferma")}
                </button>
              </form>
              <p className="nota-piccola">{t("sito.accedi.codice_nota")}</p>
              {/* (controllo di qualità del 16/12/2026, n. 23) Codice non arrivato: se ne chiede un altro senza tornare
                  indietro. La richiesta è la stessa della registrazione (il gestionale manda un codice nuovo) e serve
                  una verifica antispam nuova. */}
              {siteKey ? <Turnstile key={giro} siteKey={siteKey} lang={lingua === "zh" ? "zh-cn" : lingua} onToken={setGettone} className="turnstile" /> : null}
              <div className="accedi__azioni">
                <button type="button" className="btn btn--contorno" disabled={occupato} onClick={() => void manda()}>
                  {t("sito.accedi.rimanda")}
                </button>
                <button
                  type="button"
                  className="btn btn--contorno"
                  onClick={() => {
                    setInviato(false);
                    setCodice("");
                    setErrore(null);
                  }}
                >
                  {t("sito.registrati.correggi")}
                </button>
              </div>
            </div>
          ) : (
            <form className="blocco accedi__modulo" onSubmit={manda} noValidate>
              <h2 className="accedi__h2">{t("sito.registrati.dati_t")}</h2>
              <div className="campi campi--2">
                <div className="campo">
                  <label htmlFor={`${id}-nome`}>{t("sito.registrati.nome")}</label>
                  <input id={`${id}-nome`} value={nome} maxLength={80} autoComplete="given-name" required aria-invalid={(prova && sbagliati.nome) || undefined} aria-describedby={prova && sbagliati.nome ? `${id}-nome-errore` : undefined} onChange={(e) => setNome(e.target.value)} />
                  {prova && sbagliati.nome ? <ErroreCampo id={`${id}-nome-errore`} tipo="vuoto" /> : null}
                </div>
                <div className="campo">
                  <label htmlFor={`${id}-cognome`}>{t("sito.registrati.cognome")}</label>
                  <input id={`${id}-cognome`} value={cognome} maxLength={80} autoComplete="family-name" required aria-invalid={(prova && sbagliati.cognome) || undefined} aria-describedby={prova && sbagliati.cognome ? `${id}-cognome-errore` : undefined} onChange={(e) => setCognome(e.target.value)} />
                  {prova && sbagliati.cognome ? <ErroreCampo id={`${id}-cognome-errore`} tipo="vuoto" /> : null}
                </div>
              </div>
              <div className="campo">
                <label htmlFor={`${id}-email`}>{t("sito.prenota.email")}</label>
                <input id={`${id}-email`} type="email" value={email} maxLength={200} autoComplete="email" required dir="ltr" aria-invalid={(prova && sbagliati.email) || undefined} aria-describedby={prova && sbagliati.email ? `${id}-email-errore` : undefined} onChange={(e) => setEmail(e.target.value)} />
                {prova && sbagliati.email ? <ErroreCampo id={`${id}-email-errore`} tipo={email.trim() ? "email" : "vuoto"} /> : null}
              </div>
              <div className="trappola" aria-hidden="true">
                <label htmlFor={`${id}-sito`}>Sito</label>
                <input id={`${id}-sito`} name="werent_hp_url" tabIndex={-1} autoComplete="off" value={trappola} onChange={(e) => setTrappola(e.target.value)} />
              </div>
              <label className="consenso" htmlFor={`${id}-privacy`}>
                <input id={`${id}-privacy`} type="checkbox" checked={privacy} required aria-invalid={(prova && !privacy) || undefined} aria-describedby={prova && !privacy ? `${id}-privacy-errore` : undefined} onChange={(e) => setPrivacy(e.target.checked)} />
                <span>
                  {t("sito.registrati.privacy")}{" "}
                  <a href={percorso("/privacy-policy")} target="_blank" rel="noreferrer">
                    {t("sito.registrati.privacy_link")}
                  </a>
                </span>
              </label>
              {CONSENSO_MARKETING_ATTIVO ? (
                <label className="consenso" htmlFor={`${id}-offerte`}>
                  <input id={`${id}-offerte`} type="checkbox" checked={offerte} onChange={(e) => setOfferte(e.target.checked)} />
                  <span>{t("sito.registrati.offerte")}</span>
                </label>
              ) : null}
              {siteKey ? <Turnstile key={giro} siteKey={siteKey} lang={lingua === "zh" ? "zh-cn" : lingua} onToken={setGettone} className="turnstile" /> : null}
              {prova && (sbagliati.nome || sbagliati.cognome || sbagliati.email) ? (
                <p className="campo__errore" role="alert">
                  {t("sito.registrati.controlla")}
                </p>
              ) : null}
              {/* (controllo di qualità del 16/12/2026, n. 14) Il messaggio della privacy è collegato alla casella. */}
              {prova && !privacy ? (
                <p className="campo__errore" id={`${id}-privacy-errore`} role="alert">
                  {t("sito.registrati.serve_privacy")}
                </p>
              ) : null}
              {errore ? (
                <p className="campo__errore" role="alert">
                  {errore}
                </p>
              ) : null}
              <div>
                <button type="submit" className="btn btn--primario btn--grande" disabled={occupato} aria-disabled={occupato}>
                  {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="utente" />}
                  {t("sito.registrati.crea")}
                </button>
              </div>
            </form>
          )}
        </div>
        <div className="accedi__lato">
          <div className="carta">
            <h2 className="accedi__h2">{t("sito.registrati.perche_t")}</h2>
            <ul className="elenco-punti">
              <li>{t("sito.registrati.serve_1")}</li>
              <li>{t("sito.registrati.serve_2")}</li>
              <li>{t("sito.registrati.serve_3")}</li>
            </ul>
          </div>
          <div className="carta">
            <h2 className="accedi__h2">{t("sito.registrati.hai_account_t")}</h2>
            <p>{t("sito.registrati.hai_account_p")}</p>
            <p>
              <a className="btn btn--contorno" href={percorso("/accedi")}>
                {t("sito.accedi.titolo")}
              </a>
            </p>
          </div>
        </div>
      </div>
      <AiutoBox />
    </main>
  );
}
