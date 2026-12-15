/**
 * Blocchi delle pagine di vetrina (pacchetto P4), dalla home v4 della demo: fascia motto, tessere in evidenza, schede
 * prodotto scure, servizi, riquadro aiuto, testata di pagina con foto. Solo impaginazione: i testi arrivano già
 * tradotti dalle pagine.
 */
import type { ReactNode } from "react";

import { useLingua } from "@/i18n/contesto";
import { company } from "@/lib/company";

import { FotoLarga, FotoRiquadro } from "./foto";
import { Icona, type NomeIcona } from "./icona";
import { RecapitiSedi } from "./sedi";

/** I testi della demo vanno a capo con «<br>»: qui diventano righe, senza HTML dentro i testi. */
export function Righe({ testo }: { testo: string }) {
  const parti = testo.split(/<br\s*\/?>/i);
  return (
    <>
      {parti.map((p, i) => (
        <span key={i}>{p}</span>
      ))}
    </>
  );
}

export function Motto({ frase, riga }: { frase: string; riga?: string }) {
  return (
    <section className="motto" aria-labelledby="t-motto">
      <div className="contenitore motto__dentro">
        <h2 className="motto__frase" id="t-motto">
          <Righe testo={frase} />
        </h2>
        {riga ? <p className="motto__riga">{riga}</p> : null}
      </div>
    </section>
  );
}

export function Sezione({
  id,
  titolo,
  sotto,
  variante,
  children,
  azione,
}: {
  id: string;
  titolo: string;
  sotto?: string;
  variante?: "grigia" | "scura";
  children: ReactNode;
  azione?: ReactNode;
}) {
  return (
    <section className={`sezione${variante ? ` sezione--${variante}` : ""}`} aria-labelledby={id}>
      <div className="contenitore">
        <div className="sezione__testa">
          <div>
            <h2 id={id}>{titolo}</h2>
            {sotto ? <p>{sotto}</p> : null}
          </div>
          {azione}
        </div>
        {children}
      </div>
    </section>
  );
}

export function Tessera({
  href,
  foto,
  titolo,
  riga,
  pulsante,
  larga,
  verde,
  bollo,
}: {
  href: string;
  foto: string;
  titolo: string;
  riga: string;
  pulsante: string;
  larga?: boolean;
  verde?: boolean;
  bollo?: string;
}) {
  return (
    <a className={`tessera${larga ? " tessera--larga" : ""}${verde ? " tessera--verde" : ""}`} href={href}>
      <span className="tessera__foto" aria-hidden="true">
        <FotoRiquadro nome={foto} />
      </span>
      <span className="tessera__testo">
        {bollo ? <span className="bollo">{bollo}</span> : null}
        <span className="tessera__titolo">{titolo}</span>
        <span className="tessera__riga">{riga}</span>
        <span className={`btn btn--piccolo ${verde ? "btn--bianco" : "btn--bianco"}`}>{pulsante}</span>
      </span>
    </a>
  );
}

export function Prodotto({
  href,
  foto,
  titolo,
  riga,
  pulsante,
  etichetta,
}: {
  href: string;
  foto: string;
  titolo: string;
  riga: string;
  pulsante: string;
  etichetta?: string;
}) {
  return (
    <a className="prodotto" href={href}>
      <span className="prodotto__testo">
        <span className="prodotto__titolo">
          {titolo}
          {etichetta ? <span className="etichetta-prossimamente">{etichetta}</span> : null}
        </span>
        <span className="prodotto__riga">{riga}</span>
        <span className="btn btn--contorno-chiaro btn--piccolo">{pulsante}</span>
      </span>
      <span className="prodotto__media" aria-hidden="true">
        <FotoRiquadro nome={foto} />
      </span>
    </a>
  );
}

export type Servizio = { icona: NomeIcona; titolo: string; testo: string; href?: string; vai?: string };
export function Servizi({ voci }: { voci: Servizio[] }) {
  return (
    <ul className="servizi">
      {voci.map((v) => {
        const dentro = (
          <>
            <span className="servizi__ic" aria-hidden="true">
              <Icona nome={v.icona} />
            </span>
            <strong>{v.titolo}</strong>
            <span className="servizi__testo">{v.testo}</span>
            {v.href && v.vai ? (
              <span className="servizi__vai">
                {v.vai}
                <Icona nome="freccia" />
              </span>
            ) : null}
          </>
        );
        return <li key={v.titolo}>{v.href ? <a href={v.href}>{dentro}</a> : <div>{dentro}</div>}</li>;
      })}
    </ul>
  );
}

/** Riquadro «Serve aiuto?»: il centro aiuto è il pacchetto P7; intanto telefono, WhatsApp e contatti (company.ts). */
export function AiutoBox() {
  const { t, percorso } = useLingua();
  return (
    <section className="sezione" aria-labelledby="t-aiuto">
      <div className="contenitore">
        <div className="aiuto-box">
          <div>
            <h2 id="t-aiuto">{t("sito.aiuto.titolo")}</h2>
            <p>{t("sito.aiuto.testo")}</p>
            <RecapitiSedi />
          </div>
          <div className="aiuto-box__azioni">
            <a className="btn btn--primario" href={company.phoneHref}>
              <Icona nome="tel" />
              {t("paginaContatti.chiama")}
            </a>
            <a className="btn btn--contorno" href={company.whatsapp} target="_blank" rel="noreferrer">
              <Icona nome="wa" />
              WhatsApp
            </a>
            <a className="btn btn--contorno" href={percorso("/contatti")}>
              {t("m_contatti")}
              <Icona nome="freccia" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Testata delle pagine interne: foto larga (o fondo scuro), titolo, riga e pulsanti. */
export function TestaPagina({
  foto,
  titolo,
  sotto,
  children,
  sopra,
}: {
  foto?: string;
  titolo: string;
  sotto?: string;
  children?: ReactNode;
  sopra?: ReactNode;
}) {
  return (
    <section className={`testa-pagina${foto ? "" : " testa-pagina--senza-foto"}`} aria-labelledby="t-pagina">
      {foto ? (
        <div className="testa-pagina__foto" aria-hidden="true">
          <FotoLarga nome={foto} />
        </div>
      ) : null}
      <div className="contenitore testa-pagina__dentro">
        {sopra}
        <h1 id="t-pagina">{titolo}</h1>
        {sotto ? <p className="testa-pagina__sotto">{sotto}</p> : null}
        {children ? <div className="testa-pagina__azioni">{children}</div> : null}
      </div>
    </section>
  );
}

export function Carta({ icona, titolo, testo }: { icona?: NomeIcona; titolo: string; testo: string }) {
  return (
    <div className="carta">
      {icona ? (
        <span className="carta__ic" aria-hidden="true">
          <Icona nome={icona} />
        </span>
      ) : null}
      <h3>{titolo}</h3>
      <p>{testo}</p>
    </div>
  );
}
