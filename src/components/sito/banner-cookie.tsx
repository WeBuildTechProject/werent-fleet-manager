/**
 * Banner dei cookie delle pagine nuove (P7), nelle 9 lingue e con la grafica nuova (arabo da destra a sinistra con le
 * proprietà logiche). Stesso consenso del sito di prima (src/lib/tracking.tsx, Consent Mode v2): «Solo necessari»,
 * «Accetta tutto» o la scelta per misurazione (Google Analytics) e pubblicità (Google Ads). Non è modale: la pagina
 * resta usabile; si riapre da «Preferenze cookie» nel piè e nella cookie policy.
 * (notte del 15/12/2026) Esce già scritto dal server: prima compariva solo dopo l'avvio del codice ed era l'ultimo
 * testo grande della pagina (su un telefono lento 1,4 secondi dopo il resto). Il consenso non cambia: finché non si
 * sceglie resta tutto negato. Chi ha già scelto non lo vede (`SCRIPT_CONSENSO`), e senza JavaScript non c'è.
 */
import { useEffect, useId, useState } from "react";

import { useLingua } from "@/i18n/contesto";
import { ACCETTA_TUTTO, SOLO_NECESSARI, useConsent } from "@/lib/tracking";

export function BannerCookie() {
  const { bannerOpen, letto, conScelte, consent, save } = useConsent();
  const { t, percorso } = useLingua();
  const id = useId();
  const [scelte, setScelte] = useState(false);
  const [misura, setMisura] = useState(false);
  const [pubblicita, setPubblicita] = useState(false);

  // Riaperto dalle preferenze: si parte dalla scelta già fatta.
  useEffect(() => {
    if (!bannerOpen) return;
    setMisura(consent?.analytics ?? false);
    setPubblicita(consent?.marketing ?? false);
    if (conScelte) setScelte(true);
  }, [bannerOpen, consent, conScelte]);

  if (letto && !bannerOpen) return null;
  return (
    <section className={`banner-cookie${letto ? "" : " banner-cookie--prima"}`} role="region" aria-labelledby={`${id}-t`}>
      <div className="banner-cookie__dentro">
        <div className="banner-cookie__testo">
          <h2 id={`${id}-t`}>{t("sito.cookie.banner_titolo")}</h2>
          <p>
            {t("sito.cookie.banner_testo")} <a href={percorso("/cookie-policy")}>{t("m_cookie")}</a>
          </p>
          {scelte ? (
            <fieldset className="banner-cookie__scelte">
              <legend className="sr">{t("sito.cookie.personalizza")}</legend>
              <label>
                <input type="checkbox" checked disabled />
                <span>{t("sito.cookie.necessari")}</span>
              </label>
              <label>
                <input type="checkbox" checked={misura} onChange={(e) => setMisura(e.target.checked)} />
                <span>{t("sito.cookie.misurazione")}</span>
              </label>
              <label>
                <input type="checkbox" checked={pubblicita} onChange={(e) => setPubblicita(e.target.checked)} />
                <span>{t("sito.cookie.marketing")}</span>
              </label>
            </fieldset>
          ) : null}
        </div>
        <div className="banner-cookie__azioni">
          {scelte ? (
            <button type="button" className="btn btn--contorno" onClick={() => save({ necessary: true, analytics: misura, marketing: pubblicita })}>
              {t("sito.cookie.salva")}
            </button>
          ) : (
            <button type="button" className="btn btn--contorno" data-scelta="altro" onClick={() => setScelte(true)}>
              {t("sito.cookie.personalizza")}
            </button>
          )}
          {/* Rifiutare è facile quanto accettare: stesso aspetto dei due pulsanti (linee guida del Garante sui cookie). */}
          <button type="button" className="btn btn--primario" data-scelta="necessari" onClick={() => save(SOLO_NECESSARI)}>
            {t("sito.cookie.solo_necessari")}
          </button>
          <button type="button" className="btn btn--primario" data-scelta="tutti" onClick={() => save(ACCETTA_TUTTO)}>
            {t("sito.cookie.accetta")}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Voce «Preferenze cookie» del piè: riapre il banner. */
export function PreferenzeCookie() {
  const { reopen } = useConsent();
  const { t } = useLingua();
  return (
    <button type="button" className="piede__preferenze" onClick={reopen}>
      {t("sito.cookie.preferenze")}
    </button>
  );
}
