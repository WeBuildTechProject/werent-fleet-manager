/**
 * Blocchi ricchi delle vetrine, portati dalla demo approvata la notte del 15/12/2026 (docs/confronto-demo-sito.md):
 * «Oltre il noleggio», servizi con foto, Centro aiuto con le domande veloci, domande frequenti, fascia scura «perché»,
 * schede con foto. Le risposte delle domande frequenti sono gli articoli del centro aiuto (valori da `/config`): la
 * demo le scriveva a mano e diceva numeri diversi da quelli del gestionale.
 */
import type { ReactNode } from "react";

import { useLingua } from "@/i18n/contesto";
import { articolo, chiaveTitolo } from "@/lib/sito/aiuto";
import { fotoCategoria, nomeModelli } from "@/lib/sito/prenotazione";
import type { WConfig } from "@/lib/werent-booking.functions";

import { hrefArticolo, useTestiAiuto } from "./aiuto";
import { Prodotto, Sezione } from "./blocchi";
import { FotoAuto, FotoRiquadro } from "./foto";
import { Icona, type NomeIcona } from "./icona";

/** Elenco del check-in disegnato sopra la foto (demo: «mini-carta»); solo i documenti che il check-in chiede davvero. */
function MiniCheckin() {
  const { t } = useLingua();
  const righe: [NomeIcona, string][] = [
    ["patente", t("altriProdottiHTML.patente")],
    ["doc", t("serve_2_t")],
    ["utente", t("altriProdottiHTML.dati_del_conducente")],
  ];
  return (
    <span className="mini-carta">
      {righe.map(([icona, testo]) => (
        <span className="mini-carta__riga" key={icona}>
          <Icona nome={icona} />
          <b>{testo}</b>
          <Icona nome="check" className="mini-carta__ok" />
        </span>
      ))}
    </span>
  );
}

/** Altri prodotti WeRent: check-in online, app e First (Business nella pagina del mensile, come nella demo). */
export function OltreNoleggio({ terzo = "first" }: { terzo?: "first" | "business" }) {
  const { t, percorso } = useLingua();
  return (
    <Sezione id="t-altri" titolo={t("altriProdottiHTML.oltre_il_noleggio")} variante="grigia">
      <div className="prodotti">
        <Prodotto
          href={percorso("/checkin")}
          foto="checkin-cliente"
          titolo={t("altriProdottiHTML.check_in_online")}
          riga={t("altriProdottiHTML.tutto_pronto_prima_dell_arrivo")}
          pulsante={t("altriProdottiHTML.fai_il_check_in")}
          sopraFoto={<MiniCheckin />}
        />
        <Prodotto
          href={percorso("/app")}
          foto="checkin-telefono"
          titolo={t("r_app_t")}
          riga={t("r_app_p")}
          pulsante={t("r_app_b")}
          etichetta={t("in_arrivo")}
        />
        {terzo === "business" ? (
          <Prodotto
            href={percorso("/aziende")}
            foto="az-lounge"
            titolo="WeRent Business"
            riga={t("s_business_p")}
            pulsante={t("bf_btn")}
          />
        ) : (
          <Prodotto
            href={percorso("/first")}
            foto="first-chiave"
            titolo="WeRent First"
            riga={t("sito.home.first_riga")}
            pulsante={t("sito.home.first_btn")}
            etichetta={t("sito.comune.in_preparazione")}
          />
        )}
      </div>
    </Sezione>
  );
}

/** Servizi con foto. «Assistenza 24 ore» e «paghi al ritiro» della demo non sono confermati: testi del sito. */
export function ServiziFoto({ furgoni }: { furgoni?: boolean }) {
  const { t, percorso } = useLingua();
  return (
    <Sezione id="t-servizi" titolo={t("servizi_t")}>
      <div className="prodotti prodotti--quattro">
        <Prodotto
          href={percorso("/aiuto/pagamento")}
          foto="guida-cauzione"
          titolo={t("sito.servizi.pagamento_t")}
          riga={t("sito.servizi.pagamento_p")}
          pulsante={t("serviziHTML.come_pagare")}
        />
        <Prodotto
          href={percorso("/contatti")}
          foto="guida-danni"
          titolo={t("sito.servizi.assistenza_t")}
          riga={t("sito.servizi.assistenza_p")}
          pulsante={t("serviziHTML.assistenza")}
        />
        <Prodotto
          href={percorso("/chi-siamo#t-flotta")}
          foto={furgoni ? "az-mezzo-furgone" : "az-mezzo-minibus"}
          titolo={t("s_flotta")}
          riga={t("s_flotta_p")}
          pulsante={t("serviziHTML.la_flotta")}
        />
        <Prodotto
          href={percorso("/aziende")}
          foto="az-trasferte"
          titolo={t("s_business")}
          riga={t("s_business_p")}
          pulsante="WeRent Business"
        />
      </div>
    </Sezione>
  );
}

const RAPIDI_HOME = ["cauzione", "cancellazione", "documenti-ritiro", "danni", "volo-ritardo"];
export const RAPIDI_MENSILE = ["mensile-come", "mensile-incluso", "mensile-chiudere", "cauzione", "documenti-ritiro"];

/** Ricerca nel centro aiuto: un modulo normale verso `/aiuto?q=…`, funziona anche prima del JavaScript. */
export function CentroAiuto({ rapidi = RAPIDI_HOME }: { rapidi?: readonly string[] }) {
  const { t, percorso } = useLingua();
  return (
    <section className="sezione sezione--grigia sezione--stretta" aria-labelledby="t-centro">
      <div className="contenitore centro-aiuto">
        <div>
          <h2 id="t-centro">{t("aiuto_box_t")}</h2>
          <p>{t("aiuto_box_p")}</p>
        </div>
        <div>
          <form className="centro-aiuto__cerca" role="search" method="get" action={percorso("/aiuto")}>
            <label className="sr" htmlFor="f-centro">
              {t("aiuto_box_t")}
            </label>
            <Icona nome="lente" />
            <input id="f-centro" name="q" type="search" maxLength={120} placeholder={t("aiuto_ph")} autoComplete="off" />
            <button className="btn btn--primario" type="submit">
              {t("cerca")}
            </button>
          </form>
          <ul className="centro-aiuto__rapidi">
            {rapidi.map((id) => (
              <li key={id}>
                <a href={percorso(hrefArticolo(id))}>{t(chiaveTitolo(id))}</a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Una domanda: la chiave della domanda e l'articolo del centro aiuto che dà la risposta. */
export type Domanda = readonly [chiave: string, idArticolo: string];
export const DOMANDE_HOME: readonly Domanda[] = [
  ["q1", "pagamento"],
  ["q2", "cancellazione"],
  ["q3", "categoria"],
  ["q4", "cauzione"],
  ["q5", "eta"],
  ["q6", "carte"],
];
export const DOMANDE_FURGONI: readonly Domanda[] = [...DOMANDE_HOME, ["q8", "furgoni-patente"]];
export const DOMANDE_MENSILE: readonly Domanda[] = [
  ["sito.aiuto_art.mensile-come.titolo", "mensile-come"],
  ["qm7", "mensile-incluso"],
  ["qm8", "mensile-chiudere"],
  ["q3", "categoria"],
  ["q4", "cauzione"],
  ["q6", "carte"],
];

export function ElencoDomande({ config, domande }: { config: WConfig | null; domande: readonly Domanda[] }) {
  const { t } = useLingua();
  const { testo } = useTestiAiuto(config);
  return (
    <div className="domande">
      {domande.map(([chiave, id]) => {
        const a = articolo(id);
        if (!a) return null;
        return (
          <details className="domanda" key={chiave}>
            <summary>
              {t(chiave)}
              <Icona nome="giu" />
            </summary>
            {testo(a).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </details>
        );
      })}
    </div>
  );
}

/** Domande frequenti con «Cosa serve al ritiro» (quattro fatti in riga). */
export function Domande({ config, domande = DOMANDE_HOME }: { config: WConfig | null; domande?: readonly Domanda[] }) {
  const { t, percorso } = useLingua();
  const fatti: [NomeIcona, string, string][] = [
    ["patente", t("serve_1_t"), t("sito.furgoni.serve_patente")],
    ["doc", t("serve_2_t"), t("serve_2")],
    ["carta", t("serve_3_t"), t("sito.furgoni.serve_carta")],
    // La demo diceva «a qualsiasi ora, anche di notte»: gli orari veri sono quelli di ogni sede.
    ["orologio", t("sito.vetrina.orari_t"), t("sito.vetrina.orari_p")],
  ];
  return (
    <Sezione
      id="t-domande"
      titolo={t("domande_titolo")}
      azione={
        <a className="sezione__link" href={percorso("/aiuto")}>
          {t("domandeHomeHTML.centro_aiuto")}
        </a>
      }
    >
      <h3 className="titoletto">{t("serve_titolo")}</h3>
      <ul className="riga-fatti">
        {fatti.map(([icona, titolo, testo]) => (
          <li key={icona}>
            <Icona nome={icona} />
            <p>
              <strong>{titolo}</strong>
              <span>{testo}</span>
            </p>
          </li>
        ))}
      </ul>
      <ElencoDomande config={config} domande={domande} />
    </Sezione>
  );
}

/** Fascia scura con la foto da una parte e i motivi dall'altra (demo: «mperche»). */
export function Perche({
  id,
  foto,
  titolo,
  voci,
  children,
}: {
  id: string;
  foto: string;
  titolo: string;
  voci: readonly (readonly [string, string])[];
  children?: ReactNode;
}) {
  return (
    <section className="sezione sezione--scura" aria-labelledby={id}>
      <div className="contenitore perche">
        <div className="perche__foto" aria-hidden="true">
          <FotoRiquadro nome={foto} />
        </div>
        <div className="perche__testo">
          <h2 id={id}>{titolo}</h2>
          <ul>
            {voci.map(([t, p]) => (
              <li key={t}>
                <b>{t}</b>
                <span>{p}</span>
              </li>
            ))}
          </ul>
          {children}
        </div>
      </div>
    </section>
  );
}

/** `inStudio`: la foto è una di quelle delle categorie (/img/auto), non un'ambientazione. */
export type SchedaFoto = { foto: string; inStudio?: boolean; titolo: string; testo: string; href?: string; vai?: string };

/** Schede con la foto sopra e il testo sotto (soluzioni per le aziende, categorie dei partner, flotta). */
export function SchedeFoto({ voci, scure }: { voci: readonly SchedaFoto[]; scure?: boolean }) {
  return (
    <ul className={`schede-foto${scure ? " schede-foto--scure" : ""}`}>
      {voci.map((v) => {
        const dentro = (
          <>
            <span className="schede-foto__foto" aria-hidden="true">
              {v.inStudio ? <FotoAuto nome={v.foto} alt="" /> : <FotoRiquadro nome={v.foto} />}
            </span>
            <span className="schede-foto__testo">
              <strong>{v.titolo}</strong>
              <span>{v.testo}</span>
              {v.href && v.vai ? (
                <span className="schede-foto__vai">
                  {v.vai}
                  <Icona nome="freccia" />
                </span>
              ) : null}
            </span>
          </>
        );
        return <li key={v.titolo}>{v.href ? <a href={v.href}>{dentro}</a> : <div>{dentro}</div>}</li>;
      })}
    </ul>
  );
}

/** Vantaggi con icona, senza riquadro (demo: «az-vb», «az-vant»). */
export function Vantaggi({ voci }: { voci: readonly (readonly [NomeIcona, string, string])[] }) {
  return (
    <ul className="vantaggi" data-n={voci.length}>
      {voci.map(([icona, titolo, testo]) => (
        <li key={titolo}>
          <span className="vantaggi__ic" aria-hidden="true">
            <Icona nome={icona} />
          </span>
          <h3>{titolo}</h3>
          <p>{testo}</p>
        </li>
      ))}
    </ul>
  );
}

/** Punti con la spunta sotto i pulsanti della testata. */
export function Punti({ voci }: { voci: readonly string[] }) {
  return (
    <ul className="punti">
      {voci.map((v) => (
        <li key={v}>
          <Icona nome="check" />
          {v}
        </li>
      ))}
    </ul>
  );
}

export function Passi({ voci }: { voci: readonly (readonly [string, string])[] }) {
  return (
    <ol className="passi-numerati">
      {voci.map(([titolo, testo]) => (
        <li key={titolo}>
          <h3>{titolo}</h3>
          <p>{testo}</p>
        </li>
      ))}
    </ol>
  );
}

/** Fascia finale con l'invito (demo: «cta-registra»). */
export function Invito({ id, titolo, testo, children }: { id: string; titolo: string; testo: string; children: ReactNode }) {
  return (
    <section className="sezione sezione--stretta" aria-labelledby={id}>
      <div className="contenitore">
        <div className="invito">
          <div>
            <h2 id={id}>{titolo}</h2>
            <p>{testo}</p>
          </div>
          <div className="invito__azioni">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** Le categorie del gestionale (`/config`) in fila, senza prezzi: i prezzi dipendono dalle date. Con `href` ogni scheda porta lì. */
export function FlottaCategorie({ categorie, href }: { categorie: WConfig["categories"]; href?: string }) {
  const { t, tp } = useLingua();
  return (
    <ul className="flotta-fila" tabIndex={0} aria-label={t("sito.vetrina.categorie")}>
      {categorie.map((c) => {
        const dentro = (
          <>
            <span className="flotta-fila__cat">{c.name}</span>
            <strong>{nomeModelli(c.exampleModels, t("o_simile")) ?? c.name}</strong>
            <span className="flotta-fila__foto" aria-hidden="true">
              <FotoAuto nome={fotoCategoria(c)} alt="" />
            </span>
            <span className="flotta-fila__dati">
              {c.seats ? (
                <span>
                  <Icona nome="posti" />
                  {tp("plurale.posti", c.seats)}
                </span>
              ) : null}
              {c.transmission ? (
                <span>
                  <Icona nome="cambio" />
                  {c.transmission.toLowerCase().startsWith("auto") ? t("schedaAuto.automatico") : t("schedaAuto.manuale")}
                </span>
              ) : null}
            </span>
          </>
        );
        return <li key={c.id}>{href ? <a href={href}>{dentro}</a> : <div>{dentro}</div>}</li>;
      })}
    </ul>
  );
}
