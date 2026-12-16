/**
 * «Trova la tua prenotazione» (P6): numero ed email, il gestionale manda il link per email. Lo usano Gestisci
 * prenotazione e, dalla notte del 15/12/2026, l'ingresso del check-in online: la demo chiedeva numero e cognome e apriva
 * subito il check-in, ma il gestionale apre i dati di un cliente solo a chi riceve la sua email.
 */
import { useServerFn } from "@tanstack/react-start";
import { useId, useRef, useState, type FormEvent } from "react";

import { Turnstile } from "@/components/booking/turnstile";
import { useLingua } from "@/i18n/contesto";
import { werentCercaPrenotazione, type WConfig } from "@/lib/werent-booking.functions";

import { ErroreCampo, descrittoDa, fuocoSulPrimoErrore } from "./errore-campo";
import { Icona, type NomeIcona } from "./icona";
import { Errore, Riquadro, useTestoErrore } from "./percorso";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NUMERO = /^[A-Za-z0-9-]{4,40}$/;

/** Tre schede sotto il modulo (demo: «gs-cosa»). */
export function CosaPuoiFare({ titolo, nascosto, voci }: { titolo: string; /** Titolo solo per i lettori di schermo. */ nascosto?: boolean; voci: readonly (readonly [NomeIcona, string, string])[] }) {
  return (
    <section className="gs-cosa" aria-label={titolo}>
      <h2 className={nascosto ? "sr" : undefined}>{titolo}</h2>
      <ul className="griglia-3">
        {voci.map(([icona, nome, testo]) => (
          <li className="carta" key={nome}>
            <span className="carta__ic" aria-hidden="true">
              <Icona nome={icona} />
            </span>
            <h3>{nome}</h3>
            <p>{testo}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
export function CercaPrenotazione({ config, numeroIniziale }: { config: WConfig | null; numeroIniziale?: string | undefined }) {
  const { t, lingua, percorso } = useLingua();
  const testoErrore = useTestoErrore();
  const cerca = useServerFn(werentCercaPrenotazione);
  const id = useId();
  const [numero, setNumero] = useState(numeroIniziale ?? "");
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

  const invia = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProva(true);
    setErrore(null);
    // (controllo di qualità del 16/12/2026, n. 14) Fuoco sul primo campo sbagliato.
    if (!numeroOk || !emailOk) fuocoSulPrimoErrore(e.currentTarget);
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
                aria-describedby={descrittoDa(prova && !numero.trim() && `${id}-numero-errore`, `${id}-numero-aiuto`)}
                onChange={(e) => setNumero(e.target.value)}
              />
              {prova && !numero.trim() ? <ErroreCampo id={`${id}-numero-errore`} tipo="vuoto" /> : null}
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
                aria-describedby={prova && !emailOk ? `${id}-email-errore` : undefined}
                onChange={(e) => setEmail(e.target.value)}
              />
              {prova && !emailOk ? <ErroreCampo id={`${id}-email-errore`} tipo={email.trim() ? "email" : "vuoto"} /> : null}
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
  );
}
