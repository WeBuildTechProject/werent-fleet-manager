/**
 * Recensioni (pacchetto P13) per la home e le pagine delle sedi: solo dati veri del gestionale (`GET /recensioni`,
 * src/lib/sito/recensioni.ts). Liste vuote o gestionale che non risponde: la sezione non c'è (niente titolo vuoto).
 * Il voto si legge con la fonte e il giorno in cui lo staff l'ha letto («4,7 su 5 · 321 recensioni Google, al 01/12/2026»).
 */
import { useRef } from "react";

import { useLingua } from "@/i18n/contesto";
import { dataLunga as dataLegale, numero as migliaia } from "@/lib/sito/formati";
import { vuote, type WRecensioni } from "@/lib/sito/recensioni";

import { Icona } from "./icona";

function Stelle({ voto, etichetta }: { voto: number; etichetta: string }) {
  const piene = Math.round(voto);
  return (
    <span className="recensioni__stelle" role="img" aria-label={etichetta}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icona key={n} nome={n <= piene ? "stella-piena" : "stella"} />
      ))}
    </span>
  );
}

export function Recensioni({ dati, branchId }: { dati: WRecensioni | null; branchId?: string }) {
  const { t, info } = useLingua();
  const fila = useRef<HTMLUListElement>(null);
  // Scorrono solo con le frecce, il dito o la tastiera: niente movimento da solo come nella demo (accessibilità).
  const scorri = (verso: 1 | -1) => {
    const l = fila.current;
    if (!l) return;
    const rtl = getComputedStyle(l).direction === "rtl" ? -1 : 1;
    // «Riduci i movimenti» del sistema vale anche per lo scorrimento comandato dal codice (audit del 15/12/2026).
    const fermo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    l.scrollBy({ left: verso * rtl * l.clientWidth * 0.8, behavior: fermo ? "auto" : "smooth" });
  };
  if (vuote(dati)) return null;
  const riepiloghi = branchId ? dati!.summaries.filter((s) => s.branchId === branchId) : dati!.summaries;
  const recensioni = (branchId ? dati!.reviews.filter((r) => r.branchId === branchId || r.branchId === null) : dati!.reviews).slice(0, 12);
  if (riepiloghi.length === 0 && recensioni.length === 0) return null;
  const numero = new Intl.NumberFormat(info.locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  return (
    <section className="sezione sezione--scura recensioni" aria-labelledby="t-recensioni">
      <div className="contenitore">
        <div className="sezione__testa">
          <div>
            <h2 id="t-recensioni">{t("sito.recensioni.titolo")}</h2>
            <p>{t("sito.recensioni.sotto")}</p>
          </div>
          {recensioni.length > 3 ? (
            <div className="recensioni__frecce">
              <button type="button" aria-label={t("recensioniHTML.recensioni_precedenti")} aria-controls="lista-recensioni" onClick={() => scorri(-1)}>
                <Icona nome="sx" />
              </button>
              <button type="button" aria-label={t("recensioniHTML.recensioni_successive")} aria-controls="lista-recensioni" onClick={() => scorri(1)}>
                <Icona nome="dx" />
              </button>
            </div>
          ) : null}
        </div>
        {riepiloghi.length ? (
          <ul className="recensioni__riepiloghi">
            {riepiloghi.map((s) => {
              const voto = numero.format(s.rating);
              return (
                <li key={`${s.branchId}-${s.source}`} className="recensioni__riepilogo">
                  <strong className="recensioni__voto">{voto}</strong>
                  <Stelle voto={s.rating} etichetta={t("sito.recensioni.voto", { voto })} />
                  <span>
                    {t("sito.recensioni.riepilogo", {
                      voto,
                      numero: migliaia(s.reviewCount, info.locale),
                      fonte: s.source,
                      data: dataLegale(s.readOn, info.locale),
                    })}
                  </span>
                  {branchId ? null : <span className="recensioni__sede">{s.branchName}</span>}
                </li>
              );
            })}
          </ul>
        ) : null}
        {recensioni.length ? (
          <ul className="recensioni__elenco" id="lista-recensioni" ref={fila} tabIndex={0} aria-label={t("sito.recensioni.titolo")}>
            {recensioni.map((r) => (
              <li key={r.id} className="carta recensioni__carta">
                <Stelle voto={r.stars} etichetta={t("sito.recensioni.voto", { voto: String(r.stars) })} />
                <blockquote lang={r.lang ?? undefined}>
                  <p>{r.text}</p>
                </blockquote>
                <p className="recensioni__chi">
                  <span>{r.authorName}</span> · <span>{dataLegale(r.date, info.locale)}</span> ·{" "}
                  <span>{t("sito.recensioni.fonte", { fonte: r.source })}</span>
                </p>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
