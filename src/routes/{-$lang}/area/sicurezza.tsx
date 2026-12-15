/**
 * Area cliente, «Accesso e sicurezza» (pacchetto P8; gestionale 1.0.259, API-SITO §3quinquies punti 2 e 3): password
 * (impostarla o cambiarla; se c'è già serve quella attuale) e passkey (aggiungerne una con il WebAuthn del browser,
 * vederle, toglierle). Le passkey sono spente nel gestionale finché il responsabile non le accende: con
 * `passkeysAvailable` falso o con una risposta 503 `passkeys_unavailable` la pagina dice «presto disponibili».
 * Cambiare la password chiude le altre sessioni: il gestionale ne dà una nuova, che il server mette nel cookie.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useState, type FormEvent } from "react";

import { AvvisoErrore, CampiPasswordNuova, ConSessione, LETTURA, TestaArea, useErroreArea, useUltimoValido } from "@/components/sito/area";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import {
  areaImpostaPassword,
  areaMetodi,
  areaPasskeyElenco,
  areaPasskeyOpzioniRegistrazione,
  areaPasskeyRegistra,
  areaPasskeyTogli,
  passwordDebole,
} from "@/lib/sito/area";
import { codiceEccezione } from "@/lib/sito/chiamate";
import { dataLunga } from "@/lib/sito/formati";
import { paginaPrivata } from "@/lib/sito/pagina";
import { credenzialeInJson, erroreBrowser, opzioniCreazione, passkeySupportate } from "@/lib/sito/passkey";

export const Route = createFileRoute("/{-$lang}/area/sicurezza")({
  ...paginaPrivata("/area/sicurezza", "sito.area.scheda.sicurezza", CHIAVI_AREA),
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
      <TestaArea scheda="sicurezza" titolo={t("sito.area.scheda.sicurezza")} sotto={t("sito.sicurezza.sotto")} />
      <div className="contenitore area-corpo">
        <ConSessione>
          <Sicurezza />
        </ConSessione>
      </div>
    </main>
  );
}

function useMetodi() {
  const leggi = useServerFn(areaMetodi);
  return useQuery({ queryKey: ["area-metodi"], queryFn: () => leggi(), ...LETTURA });
}

function Sicurezza() {
  const { t } = useLingua();
  const m = useMetodi();
  const { dati, errore } = useUltimoValido(m);
  if (m.isPending) return <p className="nota-piccola">{t("sito.area.caricamento")}</p>;
  if (!dati) return <AvvisoErrore codice={errore} />;
  return (
    <div className="area-griglia area-griglia--larga">
      {errore ? (
        <div style={{ gridColumn: "1 / -1" }}>
          <AvvisoErrore codice={errore} />
        </div>
      ) : null}
      <Password impostata={dati.password.set} dal={dati.password.setAt} email={dati.email} />
      <Passkey disponibili={dati.passkeysAvailable} />
      <section className="carta" aria-labelledby="t-codice">
        <h2 id="t-codice" className="area-h2">{t("sito.accedi.modo_codice")}</h2>
        <p>{t("sito.sicurezza.codice_p")}</p>
      </section>
    </div>
  );
}

function Password({ impostata, dal, email }: { impostata: boolean; dal: string | null; email: string }) {
  const { t, info, percorso } = useLingua();
  const id = useId();
  const salva = useServerFn(areaImpostaPassword);
  const testoErrore = useErroreArea();
  const qc = useQueryClient();
  const [attuale, setAttuale] = useState("");
  const [nuova, setNuova] = useState("");
  const [ripeti, setRipeti] = useState("");
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState(false);
  const [rientra, setRientra] = useState(false);

  const invia = async (e: FormEvent) => {
    e.preventDefault();
    setErrore(null);
    setFatto(false);
    if (impostata && !attuale) return setErrore(testoErrore("current_password_required"));
    if (passwordDebole(nuova, email)) return setErrore(testoErrore("weak_password"));
    if (nuova !== ripeti) return setErrore(t("sito.accedi.password_diverse"));
    setOccupato(true);
    try {
      const r = await salva({ data: { password: nuova, currentPassword: impostata ? attuale : null } });
      if (r.ok) {
        setAttuale("");
        setNuova("");
        setRipeti("");
        // Password cambiata ma senza una sessione nuova: quella di prima non vale più, si rientra.
        if (r.data.rientra) return setRientra(true);
        setFatto(true);
        await qc.invalidateQueries({ queryKey: ["area-metodi"] });
      } else if (r.code === "member_auth") window.location.reload();
      else setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setOccupato(false);
    }
  };

  if (rientra)
    return (
      <section className="carta blocco" aria-labelledby="t-password">
        <h2 id="t-password" className="area-h2">{t("sito.accedi.modo_password")}</h2>
        <p className="avviso-riga" role="status">
          <Icona nome="check" />
          <span>{t("sito.sicurezza.password_rientra")}</span>
        </p>
        <p>
          <a className="btn btn--primario" href={percorso("/accedi")}>
            {t("sito.area.vai_accedi")}
          </a>
        </p>
      </section>
    );

  return (
    <form className="carta blocco" onSubmit={invia} noValidate aria-labelledby="t-password">
      <h2 id="t-password" className="area-h2">{t("sito.accedi.modo_password")}</h2>
      <p className="nota-piccola">{impostata ? (dal ? t("sito.sicurezza.password_dal", { data: dataLunga(dal, info.locale) }) : t("sito.sicurezza.password_si")) : t("sito.sicurezza.password_no")}</p>
      {impostata ? (
        <div className="campo">
          <label htmlFor={`${id}-attuale`}>{t("sito.sicurezza.password_attuale")}</label>
          <input id={`${id}-attuale`} type="password" value={attuale} maxLength={200} autoComplete="current-password" required dir="ltr" onChange={(e) => setAttuale(e.target.value)} />
        </div>
      ) : null}
      <CampiPasswordNuova id={id} nuova={nuova} setNuova={setNuova} ripeti={ripeti} setRipeti={setRipeti} />
      {errore ? (
        <p className="campo__errore" role="alert">
          {errore}
        </p>
      ) : null}
      <div aria-live="polite">
        {fatto ? (
          <p className="avviso-riga" role="status">
            <Icona nome="check" />
            <span>{t("sito.sicurezza.password_fatta")}</span>
          </p>
        ) : null}
      </div>
      <div>
        <button type="submit" className="btn btn--primario" disabled={occupato} aria-disabled={occupato}>
          {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="lucchetto" />}
          {impostata ? t("sito.sicurezza.cambia_password") : t("sito.sicurezza.imposta_password")}
        </button>
      </div>
    </form>
  );
}

function Passkey({ disponibili }: { disponibili: boolean }) {
  const { t, info } = useLingua();
  const elenco = useServerFn(areaPasskeyElenco);
  const opzioni = useServerFn(areaPasskeyOpzioniRegistrazione);
  const registra = useServerFn(areaPasskeyRegistra);
  const togli = useServerFn(areaPasskeyTogli);
  const testoErrore = useErroreArea();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["area-passkey"], queryFn: () => elenco(), ...LETTURA });
  const [supportate, setSupportate] = useState<boolean | null>(null);
  const [spente, setSpente] = useState(!disponibili);
  const [occupato, setOccupato] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);
  useEffect(() => setSupportate(passkeySupportate()), []);
  const chiavi = q.data?.ok ? q.data.data : [];

  const aggiorna = () => Promise.all([qc.invalidateQueries({ queryKey: ["area-passkey"] }), qc.invalidateQueries({ queryKey: ["area-metodi"] })]);

  const aggiungi = async () => {
    setErrore(null);
    setFatto(null);
    setOccupato("nuova");
    try {
      const o = await opzioni();
      if (!o.ok) {
        if (o.code === "passkeys_unavailable") setSpente(true);
        else setErrore(testoErrore(o.code));
        return;
      }
      let cred: Credential | null;
      try {
        cred = await navigator.credentials.create({ publicKey: opzioniCreazione(o.data.options) });
      } catch (e) {
        setErrore(testoErrore(erroreBrowser(e)));
        return;
      }
      if (!cred) return setErrore(testoErrore("passkey_cancelled"));
      const r = await registra({ data: { response: credenzialeInJson(cred as PublicKeyCredential), name: nomeDispositivo() } });
      if (r.ok) {
        setFatto(t("sito.passkey.aggiunta"));
        await aggiorna();
      } else if (r.code === "passkeys_unavailable") setSpente(true);
      else if (r.code === "member_auth") window.location.reload();
      else setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setOccupato(null);
    }
  };

  const elimina = async (id: string) => {
    setErrore(null);
    setFatto(null);
    setOccupato(id);
    try {
      const r = await togli({ data: { id } });
      if (r.ok) {
        setFatto(t("sito.passkey.tolta"));
        await aggiorna();
      } else setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setOccupato(null);
    }
  };

  return (
    <section className="carta blocco" aria-labelledby="t-passkey">
      <h2 id="t-passkey" className="area-h2">
        {t("sito.accedi.passkey_t")}
        {spente ? <span className="bollo bollo--chiaro">{t("sito.passkey.presto_bollo")}</span> : null}
      </h2>
      <p>{t("sito.accedi.passkey_p")}</p>
      {chiavi.length ? (
        <ul className="area-elenco passkey-elenco">
          {chiavi.map((k) => (
            <li key={k.id} className="passkey-riga">
              <Icona nome="chiave" />
              <div>
                <strong>{k.name || t("sito.passkey.senza_nome")}</strong>
                <p className="nota-piccola">
                  {t("sito.passkey.creata", { data: dataLunga(k.createdAt, info.locale) })}
                  {k.lastUsedAt ? ` · ${t("sito.passkey.usata", { data: dataLunga(k.lastUsedAt, info.locale) })}` : ""}
                </p>
              </div>
              <button type="button" className="btn btn--contorno" disabled={occupato !== null} onClick={() => void elimina(k.id)} aria-label={`${t("sito.passkey.togli")}: ${k.name || t("sito.passkey.senza_nome")}`}>
                {occupato === k.id ? <Icona nome="orologio" className="gira" /> : <Icona nome="x" />}
                {t("sito.passkey.togli")}
              </button>
            </li>
          ))}
        </ul>
      ) : q.data?.ok ? (
        <p className="nota-piccola">{t("sito.passkey.nessuna")}</p>
      ) : null}
      {spente ? (
        <p className="avviso-riga" role="status">
          <Icona nome="info" />
          <span>{t("sito.passkey.presto")}</span>
        </p>
      ) : supportate === false ? (
        <p className="nota-piccola">{t("sito.errori.passkey_not_supported")}</p>
      ) : (
        <div>
          <button type="button" className="btn btn--primario" onClick={() => void aggiungi()} disabled={occupato !== null || supportate === null}>
            {occupato === "nuova" ? <Icona nome="orologio" className="gira" /> : <Icona nome="piu" />}
            {t("sito.passkey.aggiungi")}
          </button>
        </div>
      )}
      {errore ? (
        <p className="campo__errore" role="alert">
          {errore}
        </p>
      ) : null}
      <div aria-live="polite">{fatto ? <p className="nota-piccola">{fatto}</p> : null}</div>
    </section>
  );
}

/** Nome proposto per la passkey: il tipo di dispositivo, senza dati personali (mai il modello preciso). */
function nomeDispositivo(): string {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/iPhone|iPad/.test(ua)) return "iPhone / iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Mac OS X/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "Passkey";
}
