/**
 * Pezzi del centro aiuto (pacchetto P7, dalla demo: `paginaAiuto`, `latoAiuto`, `sedeContattoHTML`): ricerca mentre
 * si scrive, elenco dei risultati, riquadro «Ti serve ancora aiuto?» con la scelta della sede. Dati delle sedi dal
 * gestionale (`/config`); l'email è quella della società (src/lib/company.ts), mai un indirizzo della demo.
 */
import { useId, useMemo, useState } from "react";

import { useLingua } from "@/i18n/contesto";
import { company } from "@/lib/company";
import {
  ARTICOLI,
  CATEGORIE,
  cerca,
  chiaveCategoria,
  chiaveTitolo,
  estratto,
  paragrafi,
  valoriAiuto,
  type Articolo,
  type VoceIndice,
} from "@/lib/sito/aiuto";
import { hrefTelefono } from "@/lib/sito/prenotazione";
import type { WConfig } from "@/lib/werent-booking.functions";

import { Icona } from "./icona";
import { telefonoSede, whatsappSede } from "./sedi";

/** Valori dei segnaposto (regole di /config) e funzione che dà i paragrafi già riempiti di un articolo. */
export function useTestiAiuto(config: WConfig | null) {
  const { t, info } = useLingua();
  return useMemo(() => {
    const valori = valoriAiuto(config, info.locale, company.email);
    return {
      valori,
      testo: (a: Articolo) => paragrafi(a, valori, t),
      titolo: (id: string) => t(chiaveTitolo(id)),
    };
  }, [config, info.locale, t]);
}

export function hrefArticolo(id: string) {
  return `/aiuto/${id}`;
}
export function hrefCategoria(id: string) {
  return `/aiuto/cat/${id}`;
}

/** Stato della ricerca del centro aiuto: indice degli articoli nella lingua della pagina e risultati mentre si scrive. */
export function useRicercaAiuto(config: WConfig | null) {
  const { t } = useLingua();
  const testi = useTestiAiuto(config);
  const [q, setQ] = useState("");
  const indice = useMemo<VoceIndice[]>(
    () =>
      ARTICOLI.map((a) => ({
        id: a.id,
        titolo: testi.titolo(a.id),
        corpo: testi.testo(a).join(" "),
        categoria: t(chiaveCategoria(a.cat)),
        parole: a.parole,
      })),
    [testi, t],
  );
  const risultati = useMemo(() => cerca(indice, q), [indice, q]);
  return { q, setQ, risultati };
}

/** Campo di ricerca: i risultati cambiano mentre si scrive (nessun invio). */
export function CampoAiuto({ q, setQ, idRisultati }: { q: string; setQ: (v: string) => void; idRisultati: string }) {
  const { t } = useLingua();
  const id = useId();
  return (
    <form className="aiuto-cerca" role="search" onSubmit={(e) => e.preventDefault()}>
      <label className="sr" htmlFor={`${id}-q`}>
        {t("paginaAiuto.cerca_nel_centro_aiuto")}
      </label>
      <Icona nome="lente" />
      <input
        id={`${id}-q`}
        type="search"
        placeholder={t("aiuto_ph")}
        value={q}
        autoComplete="off"
        maxLength={120}
        aria-controls={idRisultati}
        onChange={(e) => setQ(e.target.value)}
      />
      {q ? (
        <button type="button" className="aiuto-cerca__pulisci" aria-label={t("paginaAiuto.cancella")} onClick={() => setQ("")}>
          <Icona nome="x" />
        </button>
      ) : null}
    </form>
  );
}

/** Risultati della ricerca, annunciati ai lettori di schermo; nessun risultato = invito a guardare le categorie. */
export function RisultatiAiuto({ q, risultati, onAzzera }: { q: string; risultati: VoceIndice[]; onAzzera: () => void }) {
  const { t, tp, percorso } = useLingua();
  const cercato = q.trim();
  return (
    <>
      <p className="sr" role="status" aria-live="polite">
        {cercato ? tp("plurale.risposte", risultati.length) : ""}
      </p>
      {!cercato ? null : risultati.length ? (
        <div className="aiuto-esiti">
          <p className="aiuto-conta" aria-hidden="true">
            {tp("plurale.risposte", risultati.length)}
          </p>
          <ul className="aiuto-risultati">
            {risultati.map((x) => (
              <li key={x.id}>
                <a href={percorso(hrefArticolo(x.id))}>
                  <span className="aiuto-risultati__cat">{x.categoria}</span>
                  <strong>{x.titolo}</strong>
                  <span>{estratto(x.corpo, q)}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="aiuto-vuoto">
          <h2>
            {t("risultatiAiutoHTML.nessuna_risposta_per")} «{cercato}»
          </h2>
          <p>{t("risultatiAiutoHTML.prova_con_altre_parole_guarda")}</p>
          <div className="aiuto-vuoto__azioni">
            <button type="button" className="btn btn--contorno" onClick={onAzzera}>
              {t("risultatiAiutoHTML.vedi_tutte_le_categorie")}
            </button>
            <a className="btn btn--contorno" href={percorso("/contatti")}>
              {t("m_contatti")}
            </a>
          </div>
        </div>
      )}
    </>
  );
}

/** Griglia delle 9 categorie con il numero di articoli. */
export function GrigliaCategorie() {
  const { t, tp, percorso } = useLingua();
  return (
    <ul className="aiuto-cat">
      {CATEGORIE.map((c) => {
        const n = ARTICOLI.filter((a) => a.cat === c.id).length;
        return (
          <li key={c.id}>
            <a href={percorso(hrefCategoria(c.id))}>
              <span className="aiuto-cat__ic" aria-hidden="true">
                <Icona nome={c.icona} />
              </span>
              <span>
                <strong>{t(chiaveCategoria(c.id))}</strong>
                <span>{tp("plurale.articoli", n)}</span>
              </span>
              <Icona nome="dx" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * «Ti serve ancora aiuto?» (latoAiuto della demo): si sceglie la sede e compaiono solo il suo telefono e WhatsApp
 * (decisione della demo del 13/12: niente elenco di tutte le sedi). Per le aziende solo l'email.
 */
export function LatoAiuto({ config, aziende }: { config: WConfig | null; aziende?: boolean }) {
  const { t } = useLingua();
  const id = useId();
  const sedi = config?.branches ?? [];
  const [scelta, setScelta] = useState("");
  const sede = sedi.find((s) => s.id === scelta) ?? null;
  const mail = (
    <a className="as-lato__mail" href={`mailto:${company.email}`}>
      <Icona nome="posta" />
      <span>{company.email}</span>
    </a>
  );
  if (aziende || sedi.length === 0)
    return (
      <aside className="as-lato" aria-labelledby={`${id}-t`}>
        <h2 id={`${id}-t`}>{t("latoAiuto.ti_serve_ancora_aiuto")}</h2>
        <p>{aziende ? t("latoAiuto.per_le_aziende_risponde_l") : t("sito.aiuto.testo")}</p>
        {aziende ? null : (
          <a className="as-lato__mail" href={company.phoneHref}>
            <Icona nome="tel" />
            <bdi dir="ltr">{company.phone}</bdi>
          </a>
        )}
        {mail}
      </aside>
    );
  const tel = sede ? telefonoSede(sede) : null;
  const wa = sede ? whatsappSede(sede) : null;
  return (
    <aside className="as-lato" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`}>{t("latoAiuto.ti_serve_ancora_aiuto")}</h2>
      <p>{t("latoAiuto.scegli_la_sede_del_tuo")}</p>
      <label className="as-lato__etichetta" htmlFor={`${id}-sede`}>
        {t("latoAiuto.per_quale_sede")}
      </label>
      <select id={`${id}-sede`} className="as-lato__scelta" value={scelta} onChange={(e) => setScelta(e.target.value)}>
        <option value="">{t("latoAiuto.scegli_la_sede")}</option>
        {sedi.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <div aria-live="polite">
        {sede && tel ? (
          <div className="aiuto-sede" data-branch={sede.code}>
            <p className="aiuto-sede__nome">
              <b>{sede.name}</b>
            </p>
            <a className="aiuto-sede__num" href={hrefTelefono(tel)}>
              <bdi dir="ltr">{tel}</bdi>
            </a>
            <div className="aiuto-sede__azioni">
              <a className="btn btn--primario btn--piccolo" href={hrefTelefono(tel)}>
                <Icona nome="tel" />
                {t("sedeContattoHTML.chiama")}
              </a>
              {wa ? (
                <a className="btn btn--contorno btn--piccolo" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                  <Icona nome="wa" />
                  WhatsApp
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      {mail}
    </aside>
  );
}

/** Ritorno alla pagina sopra (centro aiuto o categoria). */
export function IndietroAiuto({ href, testo }: { href: string; testo: string }) {
  return (
    <a className="as-indietro" href={href}>
      <Icona nome="sx" />
      <span>{testo}</span>
    </a>
  );
}
