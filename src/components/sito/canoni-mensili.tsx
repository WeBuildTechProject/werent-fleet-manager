/**
 * Canoni del mensile (gestionale 1.0.264): la pagina li mette solo con `features.monthlyPrices`. Quello che il listino non
 * scrive (chilometri inclusi, costo dei km in più) «lo conferma la sede»: qui niente numeri propri e niente totali.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useId, useState } from "react";

import { useLingua } from "@/i18n/contesto";
import { euro } from "@/lib/sito/formati";
import { canoniMensili } from "@/lib/sito/mensile";
import { oggiRoma } from "@/lib/sito/prenotazione";
import type { WBranch } from "@/lib/werent-booking.functions";

import { Sezione } from "./blocchi";

export function CanoniMensili({ sedi }: { sedi: WBranch[] }) {
  const { t, lingua, info } = useLingua();
  const id = useId();
  const leggi = useServerFn(canoniMensili);
  const [sede, setSede] = useState(sedi[0]?.id ?? "");
  const [dal, setDal] = useState(() => oggiRoma());
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(dal) && dal >= oggiRoma();
  const q = useQuery({
    queryKey: ["sito-canoni", sede, dal, lingua],
    enabled: Boolean(sede) && valida,
    queryFn: async () => {
      const r = await leggi({ data: { branchId: sede, startDate: dal, lang: lingua } });
      if (!r.ok) throw r;
      return r.data;
    },
    staleTime: 60_000,
    retry: 1,
  });
  // Spenti proprio adesso: la sezione sparisce e resta la richiesta di preventivo.
  if (!sedi.length || q.data?.enabled === false) return null;
  const numero = new Intl.NumberFormat(info.locale);
  return (
    <Sezione id="t-canoni" titolo={t("sito.canoni.titolo")} sotto={t("sito.canoni.sotto")}>
      <div className="campi campi--2 canoni-scelta">
        <div className="campo">
          <label htmlFor={`${id}-sede`}>{t("sito.richiesta.campo.branchId")}</label>
          <select id={`${id}-sede`} value={sede} onChange={(e) => setSede(e.target.value)}>
            {sedi.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor={`${id}-dal`}>{t("sito.richiesta.campo.startDate")}</label>
          <input id={`${id}-dal`} type="date" dir="ltr" min={oggiRoma()} value={dal} aria-invalid={!valida || undefined} onChange={(e) => setDal(e.target.value)} />
        </div>
      </div>
      <div aria-live="polite">
        {q.isLoading ? (
          <div className="sagoma" style={{ minHeight: 160 }} />
        ) : q.data?.categories.length ? (
          <ul className="canoni">
            {q.data.categories.map((c) => (
              <li key={c.categoryId} className="carta">
                <h3>
                  {c.exampleModels ?? c.name}
                  {c.exampleModels && !/simil/i.test(c.exampleModels) ? <small> {t("o_simile")}</small> : null}
                </h3>
                {c.exampleModels ? <p className="nota-piccola">{c.name}</p> : null}
                <ul className="canoni__fasce">
                  {c.prices.map((p) => (
                    <li key={p.minDays}>
                      <span>{p.maxDays == null ? t("sito.canoni.da", { min: p.minDays }) : t("sito.canoni.da_a", { min: p.minDays, max: p.maxDays })}</span>
                      <span>
                        <strong>{euro(p.monthlyPriceCents, info.locale)}</strong> {t("sito.canoni.al_mese")}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="nota-piccola">
                  {c.kmIncludedPerMonth == null ? t("sito.canoni.km_sede") : t("sito.canoni.km", { km: numero.format(c.kmIncludedPerMonth) })}
                  <br />
                  {c.extraKmCents == null ? t("sito.canoni.extra_sede") : t("sito.canoni.extra", { prezzo: euro(c.extraKmCents, info.locale) })}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {/* Errore o nessun canone: in tutti e due i casi la strada è il preventivo. */}
            {q.data ? t("sito.canoni.nessuno") : null} <a href="#t-richiesta">{t("sito.comune.richiedi_preventivo")}</a>
          </p>
        )}
      </div>
    </Sezione>
  );
}
