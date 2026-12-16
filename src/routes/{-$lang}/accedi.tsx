/**
 * Accedi (pacchetto P8, `paginaAccedi` della demo), collegata al gestionale 1.0.259 (API-SITO §3quinquies). Decisione del
 * responsabile del 14/12/2026: codice via email, password e passkey; Google più avanti; niente Apple.
 * - Codice: email → `POST /member/codice` (risposta sempre uguale: non si capisce se l'email ha un account) → 6 cifre →
 *   `POST /member/codice/verifica`. Il codice vale 10 minuti e una volta.
 * - Password: `POST /member/password/login`; «Password dimenticata» = codice con `purpose: "password"`, poi
 *   `POST /member/password/reimposta` con la password nuova.
 * - Passkey: WebAuthn del browser; finché il gestionale risponde 503 `passkeys_unavailable` il bottone diventa «presto
 *   disponibili».
 * Turnstile (chiave da `/config`) dove il gestionale lo chiede: richiesta del codice e accesso con password. Campo trappola.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { Turnstile } from "@/components/booking/turnstile";
import { CampiPasswordNuova, CampoCodice, InArrivo, useErroreArea, useMe } from "@/components/sito/area";
import { AiutoBox, TestaPagina } from "@/components/sito/blocchi";
import { ErroreCampo, fuocoSulPrimoErrore } from "@/components/sito/errore-campo";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import {
  areaAccediPassword,
  areaChiediCodice,
  areaPasskeyAccedi,
  areaPasskeyOpzioniAccesso,
  areaReimpostaPassword,
  areaVerificaCodice,
  emailValida,
  passwordDebole,
} from "@/lib/sito/area";
import { codiceEccezione } from "@/lib/sito/chiamate";
import { datiPagina } from "@/lib/sito/pagina";
import { credenzialeInJson, erroreBrowser, opzioniAccesso, passkeySupportate } from "@/lib/sito/passkey";

export const Route = createFileRoute("/{-$lang}/accedi")({
  validateSearch: (s: Record<string, unknown>): { errore?: "link"; uscito?: 1 | "qui" } => ({
    ...(s["errore"] === "link" ? { errore: "link" as const } : {}),
    // 1 = uscito su tutti i dispositivi (confermato dal gestionale); «qui» = solo da questo.
    ...(s["uscito"] === "1" || s["uscito"] === 1 ? { uscito: 1 as const } : s["uscito"] === "qui" ? { uscito: "qui" as const } : {}),
  }),
  // Il catalogo serve solo per la chiave pubblica di Turnstile (`turnstileSiteKey`).
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_AREA, true),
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

type Modo = "codice" | "password" | "recupero";

function Contenuto() {
  const { t, percorso } = useLingua();
  const { errore: erroreLink, uscito } = Route.useSearch();
  const me = useMe();
  const [modo, setModo] = useState<Modo>("codice");
  // L'email scritta resta passando da un modo all'altro.
  const [email, setEmail] = useState("");

  // Già dentro (cookie valido): si va alla propria area. Non dopo «Esci».
  useEffect(() => {
    if (!uscito && me.data?.ok) window.location.replace(percorso("/area"));
  }, [me.data, uscito, percorso]);

  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaPagina foto="accedi-tech" titolo={t("sito.accedi.titolo")} sotto={t("sito.accedi.sotto")} />
      <div className="contenitore accedi">
        <div className="accedi__box">
          {uscito ? (
            <p className="avviso-riga" role="status">
              <Icona nome={uscito === 1 ? "check" : "info"} />
              <span>{t(uscito === 1 ? "sito.accedi.uscito" : "sito.accedi.uscito_qui")}</span>
            </p>
          ) : null}
          {erroreLink ? (
            <p className="avviso-riga avviso-riga--errore" role="alert">
              <Icona nome="info" />
              <span>{t("sito.accedi.link_non_valido")}</span>
            </p>
          ) : null}
          {modo !== "recupero" ? (
            <div className="scelta-modo" role="group" aria-label={t("sito.accedi.come_entri")}>
              {(["codice", "password"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={modo === m} className={modo === m ? "attivo" : undefined} onClick={() => setModo(m)}>
                  <Icona nome={m === "codice" ? "posta" : "lucchetto"} />
                  {t(`sito.accedi.modo_${m}`)}
                </button>
              ))}
            </div>
          ) : null}
          {modo === "codice" ? <ConCodice email={email} setEmail={setEmail} /> : null}
          {modo === "password" ? <ConPassword email={email} setEmail={setEmail} dimenticata={() => setModo("recupero")} /> : null}
          {modo === "recupero" ? <Recupero email={email} setEmail={setEmail} indietro={() => setModo("password")} /> : null}
          <ConPasskey />
        </div>
        <div className="accedi__lato">
          {/* Demo «Un solo account per tutto»: solo quello che l'account fa davvero oggi. */}
          <div className="carta">
            <h2 className="accedi__h2">{t("sito.registrati.perche_t")}</h2>
            <ul className="elenco-spunte">
              {["serve_1", "serve_2", "serve_3"].map((k) => (
                <li key={k}>
                  <Icona nome="check" />
                  <span>{t(`sito.registrati.${k}`)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="carta">
            <h2 className="accedi__h2">{t("sito.accedi.nuovo_t")}</h2>
            <p>{t("sito.accedi.nuovo_p")}</p>
            <p>
              <a className="btn btn--primario" href={percorso("/registrati")}>
                {t("sito.accedi.registrati")}
              </a>
            </p>
          </div>
          <div className="carta">
            <h2 className="accedi__h2">{t("gestisci")}</h2>
            <p>{t("sito.accedi.gestisci_p")}</p>
            <p>
              <a className="btn btn--contorno" href={percorso("/gestisci")}>
                {t("gestisci")}
              </a>
            </p>
          </div>
          <InArrivo titolo={t("sito.accedi.google_t")} testo={t("sito.accedi.google_p")} />
        </div>
      </div>
      <AiutoBox />
    </main>
  );
}

/* ------------------------------------------------------------------ pezzi comuni dei moduli */

/** Chiave pubblica di Turnstile e gettone (vale una volta: dopo ogni invio se ne chiede uno nuovo). */
function useTurnstile() {
  const { config } = Route.useLoaderData();
  const { lingua } = useLingua();
  const siteKey = config?.turnstileSiteKey ?? null;
  const [gettone, setGettone] = useState<string | null>(null);
  const [giro, setGiro] = useState(0);
  return {
    siteKey,
    gettone,
    manca: Boolean(siteKey && !gettone),
    nuovo: () => {
      setGettone(null);
      setGiro((n) => n + 1);
    },
    riquadro: siteKey ? <Turnstile key={giro} siteKey={siteKey} lang={lingua === "zh" ? "zh-cn" : lingua} onToken={setGettone} className="turnstile" /> : null,
  };
}

function CampoEmail({ id, email, setEmail, sbagliata }: { id: string; email: string; setEmail: (v: string) => void; sbagliata: boolean }) {
  const { t } = useLingua();
  return (
    <div className="campo">
      <label htmlFor={id}>{t("sito.prenota.email")}</label>
      <input
        id={id}
        type="email"
        value={email}
        maxLength={200}
        autoComplete="username"
        required
        dir="ltr"
        aria-invalid={sbagliata || undefined}
        aria-describedby={sbagliata ? `${id}-errore` : undefined}
        onChange={(e) => setEmail(e.target.value)}
      />
      {sbagliata ? (
        <span className="campo__errore" id={`${id}-errore`} role="alert">
          {t("sito.accedi.email_non_valida")}
        </span>
      ) : null}
    </div>
  );
}

function Trappola({ id, valore, cambia }: { id: string; valore: string; cambia: (v: string) => void }) {
  return (
    <div className="trappola" aria-hidden="true">
      <label htmlFor={`${id}-sito`}>Sito</label>
      <input id={`${id}-sito`} name="werent_hp_url" tabIndex={-1} autoComplete="off" value={valore} onChange={(e) => cambia(e.target.value)} />
    </div>
  );
}

function Errore({ testo }: { testo: string | null }) {
  return testo ? (
    <p className="campo__errore" role="alert">
      {testo}
    </p>
  ) : null;
}

function Invia({ occupato, icona, children }: { occupato: boolean; icona: "posta" | "lucchetto" | "check" | "utente"; children: ReactNode }) {
  return (
    <button type="submit" className="btn btn--primario btn--grande" disabled={occupato} aria-disabled={occupato}>
      {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome={icona} />}
      {children}
    </button>
  );
}

const vaiAllArea = (percorso: (p: string) => string) => window.location.assign(percorso("/area"));

/* ------------------------------------------------------------------ codice via email */

/**
 * Primo passo: l'email (e Turnstile); secondo: il codice di 6 cifre. «Rimanda» chiede un codice nuovo, che annulla i
 * precedenti. Usato anche dal recupero della password (`purpose: "password"`).
 */
function useRichiestaCodice(purpose: "accesso" | "password") {
  const { lingua } = useLingua();
  const chiedi = useServerFn(areaChiediCodice);
  const testoErrore = useErroreArea();
  const ts = useTurnstile();
  const [trappola, setTrappola] = useState("");
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [inviato, setInviato] = useState(false);
  const manda = async (email: string) => {
    setErrore(null);
    if (ts.manca) {
      setErrore(testoErrore("turnstile_failed"));
      return;
    }
    setOccupato(true);
    try {
      const r = await chiedi({ data: { email: email.trim(), lang: lingua, purpose, turnstileToken: ts.gettone, website: trappola || null } });
      if (r.ok) setInviato(true);
      else setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setOccupato(false);
      ts.nuovo();
    }
  };
  return { ts, trappola, setTrappola, occupato, errore, inviato, setInviato, manda };
}

function ConCodice({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  const { t, percorso } = useLingua();
  const id = useId();
  const verifica = useServerFn(areaVerificaCodice);
  const testoErrore = useErroreArea();
  const rc = useRichiestaCodice("accesso");
  const [prova, setProva] = useState(false);
  const [codice, setCodice] = useState("");
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const passo2 = useRef<HTMLDivElement>(null);
  const emailOk = emailValida(email);

  const chiedi = async (e: FormEvent) => {
    e.preventDefault();
    setProva(true);
    if (!emailOk || rc.occupato) return;
    await rc.manda(email);
    requestAnimationFrame(() => passo2.current?.focus());
  };
  const entra = async (e: FormEvent) => {
    e.preventDefault();
    setErrore(null);
    if (!/^\d{6}$/.test(codice)) {
      setErrore(testoErrore("invalid_code"));
      return;
    }
    setOccupato(true);
    try {
      const r = await verifica({ data: { email: email.trim(), code: codice } });
      if (r.ok) return vaiAllArea(percorso);
      setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    }
    setOccupato(false);
  };

  if (rc.inviato)
    return (
      <div ref={passo2} tabIndex={-1} className="blocco">
        <h2 className="accedi__h2">{t("sito.accedi.codice_inviato_t")}</h2>
        <p>{t("sito.accedi.codice_inviato", { email: email.trim() })}</p>
        <form onSubmit={entra} noValidate className="accedi__modulo">
          <CampoCodice id={`${id}-codice`} valore={codice} cambia={setCodice} sbagliato={Boolean(errore)} />
          <Errore testo={errore} />
          <Invia occupato={occupato} icona="check">
            {t("sito.accedi.entra")}
          </Invia>
        </form>
        <p className="nota-piccola">{t("sito.accedi.codice_nota")}</p>
        <div className="accedi__azioni">
          <button type="button" className="btn btn--contorno" onClick={() => void rc.manda(email)} disabled={rc.occupato}>
            {t("sito.accedi.rimanda")}
          </button>
          <button
            type="button"
            className="btn btn--contorno"
            onClick={() => {
              rc.setInviato(false);
              setCodice("");
              setErrore(null);
            }}
          >
            {t("sito.accedi.altra_email")}
          </button>
        </div>
        {rc.ts.riquadro}
        <Errore testo={rc.errore} />
      </div>
    );

  return (
    <form className="blocco accedi__modulo" onSubmit={chiedi} noValidate>
      <h2 className="accedi__h2">{t("sito.accedi.codice_t")}</h2>
      <p>{t("sito.accedi.codice_p")}</p>
      <CampoEmail id={`${id}-email`} email={email} setEmail={setEmail} sbagliata={prova && !emailOk} />
      <Trappola id={id} valore={rc.trappola} cambia={rc.setTrappola} />
      {rc.ts.riquadro}
      <Errore testo={rc.errore} />
      <Invia occupato={rc.occupato} icona="posta">
        {t("sito.accedi.manda_codice")}
      </Invia>
    </form>
  );
}

/* ------------------------------------------------------------------ password */

function ConPassword({ email, setEmail, dimenticata }: { email: string; setEmail: (v: string) => void; dimenticata: () => void }) {
  const { t, percorso } = useLingua();
  const id = useId();
  const accedi = useServerFn(areaAccediPassword);
  const testoErrore = useErroreArea();
  const ts = useTurnstile();
  const [password, setPassword] = useState("");
  const [trappola, setTrappola] = useState("");
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const emailOk = emailValida(email);

  const entra = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProva(true);
    setErrore(null);
    // (controllo di qualità del 16/12/2026, n. 14) Fuoco sul primo campo sbagliato.
    if (!emailOk || !password) fuocoSulPrimoErrore(e.currentTarget);
    if (!emailOk || !password || occupato) return;
    if (ts.manca) return setErrore(testoErrore("turnstile_failed"));
    setOccupato(true);
    try {
      const r = await accedi({ data: { email: email.trim(), password, turnstileToken: ts.gettone, website: trappola || null } });
      if (r.ok) return vaiAllArea(percorso);
      setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    }
    ts.nuovo();
    setOccupato(false);
  };

  return (
    <form className="blocco accedi__modulo" onSubmit={entra} noValidate>
      <h2 className="accedi__h2">{t("sito.accedi.password_t")}</h2>
      <CampoEmail id={`${id}-email`} email={email} setEmail={setEmail} sbagliata={prova && !emailOk} />
      <div className="campo">
        <label htmlFor={`${id}-pw`}>{t("sito.accedi.password_campo")}</label>
        <input
          id={`${id}-pw`}
          type="password"
          value={password}
          maxLength={200}
          autoComplete="current-password"
          required
          dir="ltr"
          aria-invalid={(prova && !password) || undefined}
          aria-describedby={prova && !password ? `${id}-pw-errore` : undefined}
          onChange={(e) => setPassword(e.target.value)}
        />
        {prova && !password ? <ErroreCampo id={`${id}-pw-errore`} tipo="vuoto" /> : null}
      </div>
      <Trappola id={id} valore={trappola} cambia={setTrappola} />
      {ts.riquadro}
      <Errore testo={errore} />
      <Invia occupato={occupato} icona="lucchetto">
        {t("sito.accedi.entra")}
      </Invia>
      <p>
        <button type="button" className="link-bottone" onClick={dimenticata}>
          {t("sito.accedi.dimenticata")}
        </button>
      </p>
    </form>
  );
}

/** Password dimenticata: codice via email (scopo «password»), poi codice e password nuova insieme. */
function Recupero({ email, setEmail, indietro }: { email: string; setEmail: (v: string) => void; indietro: () => void }) {
  const { t, percorso } = useLingua();
  const id = useId();
  const reimposta = useServerFn(areaReimpostaPassword);
  const testoErrore = useErroreArea();
  const rc = useRichiestaCodice("password");
  const [prova, setProva] = useState(false);
  const [codice, setCodice] = useState("");
  const [nuova, setNuova] = useState("");
  const [ripeti, setRipeti] = useState("");
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const passo2 = useRef<HTMLDivElement>(null);
  const emailOk = emailValida(email);

  const chiedi = async (e: FormEvent) => {
    e.preventDefault();
    setProva(true);
    if (!emailOk || rc.occupato) return;
    await rc.manda(email);
    requestAnimationFrame(() => passo2.current?.focus());
  };
  const salva = async (e: FormEvent) => {
    e.preventDefault();
    setErrore(null);
    if (!/^\d{6}$/.test(codice)) return setErrore(testoErrore("invalid_code"));
    if (passwordDebole(nuova, email)) return setErrore(testoErrore("weak_password"));
    if (nuova !== ripeti) return setErrore(t("sito.accedi.password_diverse"));
    setOccupato(true);
    try {
      const r = await reimposta({ data: { email: email.trim(), code: codice, password: nuova } });
      if (r.ok) return vaiAllArea(percorso);
      setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    }
    setOccupato(false);
  };

  return (
    <div className="blocco">
      <h2 className="accedi__h2">{t("sito.accedi.recupero_t")}</h2>
      {!rc.inviato ? (
        <form onSubmit={chiedi} noValidate className="accedi__modulo">
          <p>{t("sito.accedi.recupero_p")}</p>
          <CampoEmail id={`${id}-email`} email={email} setEmail={setEmail} sbagliata={prova && !emailOk} />
          <Trappola id={id} valore={rc.trappola} cambia={rc.setTrappola} />
          {rc.ts.riquadro}
          <Errore testo={rc.errore} />
          <Invia occupato={rc.occupato} icona="posta">
            {t("sito.accedi.manda_codice")}
          </Invia>
        </form>
      ) : (
        <div ref={passo2} tabIndex={-1}>
          <p>{t("sito.accedi.codice_inviato", { email: email.trim() })}</p>
          <form onSubmit={salva} noValidate className="accedi__modulo">
            <CampoCodice id={`${id}-codice`} valore={codice} cambia={setCodice} />
            <CampiPasswordNuova id={id} nuova={nuova} setNuova={setNuova} ripeti={ripeti} setRipeti={setRipeti} />
            <Errore testo={errore} />
            <Invia occupato={occupato} icona="check">
              {t("sito.accedi.salva_password")}
            </Invia>
          </form>
          <p className="nota-piccola">{t("sito.accedi.codice_nota")}</p>
          {/* (controllo di qualità del 16/12/2026, n. 23) Codice non arrivato: se ne chiede un altro, come nell'accesso con
              il codice, con la sua verifica antispam. */}
          {rc.ts.riquadro}
          <Errore testo={rc.errore} />
          <div className="accedi__azioni">
            <button type="button" className="btn btn--contorno" onClick={() => void rc.manda(email)} disabled={rc.occupato}>
              {t("sito.accedi.rimanda")}
            </button>
          </div>
        </div>
      )}
      <p>
        <button type="button" className="link-bottone" onClick={indietro}>
          {t("sito.accedi.torna_password")}
        </button>
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ passkey */

function ConPasskey() {
  const { t, percorso } = useLingua();
  const opzioni = useServerFn(areaPasskeyOpzioniAccesso);
  const accedi = useServerFn(areaPasskeyAccedi);
  const testoErrore = useErroreArea();
  const [supportate, setSupportate] = useState<boolean | null>(null);
  const [nonDisponibili, setNonDisponibili] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  useEffect(() => setSupportate(passkeySupportate()), []);

  const entra = async () => {
    setErrore(null);
    setOccupato(true);
    try {
      const o = await opzioni();
      if (!o.ok) {
        if (o.code === "passkeys_unavailable") setNonDisponibili(true);
        else setErrore(testoErrore(o.code));
        return;
      }
      let cred: Credential | null;
      try {
        cred = await navigator.credentials.get({ publicKey: opzioniAccesso(o.data.options) });
      } catch (e) {
        setErrore(testoErrore(erroreBrowser(e)));
        return;
      }
      if (!cred) return setErrore(testoErrore("passkey_cancelled"));
      const r = await accedi({ data: { response: credenzialeInJson(cred as PublicKeyCredential) } });
      if (r.ok) return vaiAllArea(percorso);
      if (r.code === "passkeys_unavailable") setNonDisponibili(true);
      else setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setOccupato(false);
    }
  };

  return (
    <div className="carta accedi__passkey">
      <h2 className="accedi__h2">{t("sito.accedi.passkey_t")}</h2>
      <p>{t("sito.accedi.passkey_p")}</p>
      {nonDisponibili ? (
        <p className="avviso-riga" role="status">
          <Icona nome="info" />
          <span>{t("sito.passkey.presto")}</span>
        </p>
      ) : supportate === false ? (
        <p className="nota-piccola">{t("sito.errori.passkey_not_supported")}</p>
      ) : (
        <button type="button" className="btn btn--contorno" onClick={() => void entra()} disabled={occupato || supportate === null} aria-disabled={occupato || undefined}>
          {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="chiave" />}
          {t("sito.accedi.passkey_entra")}
        </button>
      )}
      <Errore testo={errore} />
    </div>
  );
}
