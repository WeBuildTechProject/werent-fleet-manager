/**
 * Pezzi comuni dell'area cliente e del check-in (pacchetti P8 e P11, `paginaArea` della demo): testata con le schede,
 * uscita, avviso di accesso scaduto, testi degli errori, campo del codice di 6 cifre, caricamento di un documento. I dati
 * arrivano solo dal gestionale (src/lib/sito/area.ts): nessun dato di prova scritto nella pagina.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useId, useRef, useState, type ReactNode } from "react";

import { useLingua } from "@/i18n/contesto";
import { PASSWORD_MIN, areaEsci, areaMe, areaNoleggi, chiaveErroreArea, type CodiceErrore, type EsitoArea, type LinkSito } from "@/lib/sito/area";
import { ANTEPRIMA_SCADUTA, codiceEccezione, fetchSito, statoLettura } from "@/lib/sito/chiamate";
import { ACCEPT_FILE, MAX_FILE, problemaFile, tipoDaContenuto } from "@/lib/sito/file";
import { dataLunga } from "@/lib/sito/formati";

import { FotoLarga } from "./foto";
import { Icona } from "./icona";

export const SCHEDE_AREA = [
  { voce: "panoramica", href: "/area" },
  { voce: "prenotazioni", href: "/area/prenotazioni" },
  { voce: "profilo", href: "/area/profilo" },
  { voce: "sicurezza", href: "/area/sicurezza" },
  { voce: "documenti", href: "/area/documenti" },
  { voce: "segnalazioni", href: "/area/segnalazioni" },
] as const;
export type SchedaArea = (typeof SCHEDE_AREA)[number]["voce"];

/**
 * (revisione del 15/12/2026, M4) Letture dell'area e del check-in: niente rilettura tornando sulla scheda del browser o
 * quando torna la rete. Scegliere una foto o guardare l'email fa uscire e rientrare dalla pagina, e una rilettura andata
 * male toglieva il modulo con i dati già scritti.
 */
export const LETTURA = { retry: 0, refetchOnWindowFocus: false, refetchOnReconnect: false } as const;

/**
 * Ultimo stato valido di una lettura e, a parte, l'errore dell'ultima: se una rilettura va male la pagina tiene quello che
 * mostrava e l'errore va sopra il modulo (`AvvisoErrore`).
 */
export function useUltimoValido<T>(q: { data: EsitoArea<T> | undefined; error: unknown }): { dati: T | null; errore: string | null } {
  const [ultimo, setUltimo] = useState<T | null>(null);
  const stato = statoLettura(q, ultimo);
  if (stato.dati !== ultimo) setUltimo(stato.dati);
  return stato;
}

/** Dati del cliente collegato (`GET /member/me`), condivisi tra le schede. */
export function useMe() {
  const leggi = useServerFn(areaMe);
  return useQuery({
    queryKey: ["area-me"],
    queryFn: async () => leggi(),
    staleTime: 60_000,
    ...LETTURA,
  });
}

/** Noleggi del cliente (`GET /member/rentals`), con i nomi delle categorie nella lingua della pagina. */
export function useNoleggi() {
  const { lingua } = useLingua();
  const leggi = useServerFn(areaNoleggi);
  return useQuery({ queryKey: ["area-noleggi", lingua], queryFn: () => leggi({ data: { lang: lingua } }), ...LETTURA });
}

/** Indirizzo nella lingua della pagina per «Gestisci» o per il check-in (il gettone vale 30 minuti). */
export function useHrefLink() {
  const { percorso } = useLingua();
  return (l: LinkSito, tipo: "prenotazione" | "checkin") => `${percorso(`/${tipo}/${encodeURIComponent(l.code)}`)}?t=${encodeURIComponent(l.t)}`;
}

/** Una foto per scheda, come nella demo. */
const FOTO_SCHEDA: Record<SchedaArea, string> = {
  panoramica: "area-costa",
  prenotazioni: "area-viaggi",
  documenti: "area-fatture",
  segnalazioni: "aiuto-banco",
  profilo: "area-dati",
  sicurezza: "accedi-tech",
};

export function TestaArea({ scheda, titolo, sotto, children }: { scheda: SchedaArea; titolo: string; sotto?: string; children?: ReactNode }) {
  const { t, percorso } = useLingua();
  const esci = useServerFn(areaEsci);
  const qc = useQueryClient();
  const testoErrore = useErroreArea();
  const [uscendo, setUscendo] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const vai = async () => {
    setUscendo(true);
    setErrore(null);
    try {
      const r = await esci();
      qc.removeQueries({ queryKey: ["area-me"] });
      // «Su tutti i dispositivi» solo se il gestionale lo ha confermato.
      window.location.assign(percorso(r.data.ovunque ? "/accedi?uscito=1" : "/accedi?uscito=qui"));
    } catch (e) {
      // La chiamata non è riuscita: il cookie c'è ancora, quindi non si è usciti.
      const c = codiceEccezione(e);
      setErrore(c === ANTEPRIMA_SCADUTA ? testoErrore(c) : t("sito.area.esci_errore"));
      setUscendo(false);
    }
  };
  return (
    <>
      <section className="testa-pagina area-testa" aria-labelledby="t-pagina">
        <div className="testa-pagina__foto" aria-hidden="true">
          <FotoLarga nome={FOTO_SCHEDA[scheda]} />
        </div>
        <div className="contenitore testa-pagina__dentro">
          <p className="legale-occhiello">{t("sito.area.la_tua_area")}</p>
          <h1 id="t-pagina">{titolo}</h1>
          {sotto ? <p className="testa-pagina__sotto">{sotto}</p> : null}
          {children}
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
      {errore ? (
        <div className="contenitore" style={{ marginTop: 16 }}>
          <div className="avviso-riga avviso-riga--errore" role="alert">
            <Icona nome="info" />
            <p>{errore}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Testo di un errore dell'area nella lingua della pagina (mai il `message` italiano del gestionale nelle altre lingue). */
export function useErroreArea(dove: "area" | "checkin" = "area") {
  const { t } = useLingua();
  return (codice: CodiceErrore | string) => t(chiaveErroreArea(codice, dove)) || t("sito.errori.generico");
}

/** Campo del codice di 6 cifre arrivato per email: solo cifre, completamento automatico dal messaggio sul telefono. */
export function CampoCodice({ id, valore, cambia, sbagliato, descritto }: { id: string; valore: string; cambia: (v: string) => void; sbagliato?: boolean; descritto?: string }) {
  const { t } = useLingua();
  return (
    <div className="campo">
      <label htmlFor={id}>{t("sito.accedi.codice_campo")}</label>
      <input
        id={id}
        className="campo-codice"
        value={valore}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        dir="ltr"
        required
        aria-invalid={sbagliato || undefined}
        aria-describedby={descritto}
        onChange={(e) => cambia(e.target.value.replace(/\D/g, "").slice(0, 6))}
      />
    </div>
  );
}

export type EsitoCaricamento = { ok: true; data: Record<string, unknown> } | { ok: false; code: string };

/** Manda un file a una rotta del sito (corpo = file). Prima controlla tipo e dimensione, come il gestionale. */
export async function mandaFile(url: string, file: File, headers: Record<string, string> = {}): Promise<EsitoCaricamento> {
  if (file.size > MAX_FILE) return { ok: false, code: "file_too_large" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const p = problemaFile(bytes);
  if (p) return { ok: false, code: p };
  try {
    const r = await fetchSito(url, { method: "POST", body: bytes, headers: { "content-type": tipoDaContenuto(bytes)!, ...headers }, credentials: "same-origin" });
    const j = (await r.json().catch(() => null)) as EsitoCaricamento | null;
    if (j && typeof j === "object" && "ok" in j) return j;
    return { ok: false, code: "unreachable" };
  } catch (e) {
    return { ok: false, code: codiceEccezione(e) };
  }
}

/**
 * Riquadro di un documento (patente o documento d'identità, fronte o retro): stato, data e bottone per caricare o
 * sostituire. Il file resta «da verificare» finché lo staff non lo controlla al banco.
 */
export function CaricaDocumento({
  titolo,
  stato,
  caricatoIl,
  invia,
  dopo,
  dove = "area",
}: {
  titolo: string;
  stato: "da_verificare" | "verificato" | null;
  caricatoIl: string | null;
  invia: (file: File) => Promise<EsitoCaricamento>;
  dopo: () => void;
  dove?: "area" | "checkin";
}) {
  const { t, info } = useLingua();
  const testoErrore = useErroreArea(dove);
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState(false);
  const scelto = async (f: File | undefined) => {
    if (!f) return;
    setOccupato(true);
    setErrore(null);
    setFatto(false);
    const r = await invia(f);
    setOccupato(false);
    if (campo.current) campo.current.value = "";
    if (r.ok) {
      setFatto(true);
      dopo();
    } else if (r.code === "member_auth") window.location.reload();
    else {
      setErrore(testoErrore(r.code));
      // (gestionale 1.0.261) Al posto di questo conducente c'è un'altra persona: si rilegge lo stato, così nome e foto
      // mostrati sono quelli giusti, e l'avviso dice di controllare e ricaricare la foto.
      if (r.code === "driver_changed") dopo();
    }
  };
  return (
    <div className="carta doc-slot">
      <div className="doc-slot__testa">
        <Icona nome={stato ? "check" : "patente"} />
        <strong>{titolo}</strong>
      </div>
      <p className="nota-piccola">
        {stato ? (
          <>
            <span className={`stato${stato === "verificato" ? " stato--ok" : ""}`}>{t(`sito.documenti.stato.${stato}`)}</span>{" "}
            {caricatoIl ? t("sito.documenti.caricato_il", { data: dataLunga(caricatoIl, info.locale) }) : null}
          </>
        ) : (
          t("sito.documenti.mancante")
        )}
      </p>
      {/* Campo file nascosto: lo apre il bottone, che si raggiunge con la tastiera e ha il nome del documento. */}
      <input ref={campo} id={id} type="file" accept={ACCEPT_FILE} hidden tabIndex={-1} aria-label={titolo} onChange={(e) => void scelto(e.target.files?.[0])} />
      <button type="button" className="btn btn--contorno" disabled={occupato} aria-disabled={occupato || undefined} aria-label={`${stato ? t("sito.documenti.sostituisci") : t("sito.documenti.carica")}: ${titolo}`} onClick={() => campo.current?.click()}>
        {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="foto" />}
        {occupato ? t("sito.documenti.caricamento") : stato ? t("sito.documenti.sostituisci") : t("sito.documenti.carica")}
      </button>
      <div aria-live="polite">
        {/* (gestionale 1.0.260) Cambiando patente o documento le foto di prima non valgono più: il «caricato» sparisce. */}
        {fatto && stato ? <p className="nota-piccola">{t("sito.documenti.caricato")}</p> : null}
        {errore ? (
          <p className="campo__errore" role="alert">
            {errore}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Password nuova due volte, con la regola del gestionale (almeno 12 caratteri, diversa dall'email). */
export function CampiPasswordNuova({ id, nuova, setNuova, ripeti, setRipeti }: { id: string; nuova: string; setNuova: (v: string) => void; ripeti: string; setRipeti: (v: string) => void }) {
  const { t } = useLingua();
  return (
    <>
      <div className="campo">
        <label htmlFor={`${id}-nuova`}>{t("sito.accedi.password_nuova")}</label>
        <input id={`${id}-nuova`} type="password" value={nuova} minLength={PASSWORD_MIN} maxLength={200} autoComplete="new-password" required dir="ltr" aria-describedby={`${id}-regola`} onChange={(e) => setNuova(e.target.value)} />
        <span className="campo__aiuto" id={`${id}-regola`}>
          {t("sito.accedi.password_regola", { n: PASSWORD_MIN })}
        </span>
      </div>
      <div className="campo">
        <label htmlFor={`${id}-ripeti`}>{t("sito.accedi.password_ripeti")}</label>
        <input id={`${id}-ripeti`} type="password" value={ripeti} maxLength={200} autoComplete="new-password" required dir="ltr" onChange={(e) => setRipeti(e.target.value)} />
      </div>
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

/** Sessione mancante o scaduta: si rientra da Accedi. */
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
  // (controllo di qualità del 16/12/2026, n. 8) Una via d'uscita: si ricarica la pagina e si rilegge tutto.
  return (
    <div className="avviso-riga avviso-riga--errore" role="alert">
      <Icona nome="info" />
      <div style={{ display: "grid", gap: 10 }}>
        <p>{t("sito.area.non_raggiungibile")}</p>
        <div>
          <button type="button" className="btn btn--contorno btn--piccolo" onClick={() => window.location.reload()}>
            {t("sito.prenota.riprova")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Avviso giusto per l'errore di una lettura: accesso dell'area scaduto, accesso all'anteprima scaduto, il resto. */
export function AvvisoErrore({ codice }: { codice: string | null }) {
  const testoErrore = useErroreArea();
  if (codice === "member_auth") return <AccessoScaduto />;
  if (codice !== ANTEPRIMA_SCADUTA) return <NonRaggiungibile />;
  return (
    <div className="avviso-riga avviso-riga--errore" role="alert">
      <Icona nome="info" />
      <p>{testoErrore(codice)}</p>
    </div>
  );
}

/** Contenuto di una scheda: controlla la sessione prima di mostrare i dati. */
export function ConSessione({ children }: { children: ReactNode }) {
  const { t } = useLingua();
  const me = useMe();
  const { dati, errore } = useUltimoValido(me);
  if (me.isPending)
    return (
      <p className="nota-piccola" role="status">
        {t("sito.area.caricamento")}
      </p>
    );
  if (!dati) return <AvvisoErrore codice={errore} />;
  return (
    <>
      {errore ? <AvvisoErrore codice={errore} /> : null}
      {children}
    </>
  );
}
