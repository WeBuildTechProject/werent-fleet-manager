/**
 * Banner dei cookie delle pagine nuove (P7), nelle 9 lingue e con la grafica nuova (arabo da destra a sinistra con le
 * proprietà logiche). Stesso consenso del sito di prima (src/lib/tracking.tsx, Consent Mode v2): «Solo necessari»,
 * «Accetta tutto» o la scelta per misurazione (Google Analytics) e pubblicità (Google Ads). Non è modale: la pagina
 * resta usabile; si riapre da «Preferenze cookie» nel piè e nella cookie policy.
 */
import { useEffect, useId, useState } from "react";

import { useLingua } from "@/i18n/contesto";
import { useConsent } from "@/lib/tracking";

export function BannerCookie() {
  const { bannerOpen, consent, save } = useConsent();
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
  }, [bannerOpen, consent]);

  if (!bannerOpen) return null;
  return (
    <section className="banner-cookie" role="region" aria-labelledby={`${id}-t`}>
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
            <button type="button" className="btn btn--contorno" onClick={() => setScelte(true)}>
              {t("sito.cookie.personalizza")}
            </button>
          )}
          {/* Rifiutare è facile quanto accettare: stesso aspetto dei due pulsanti (linee guida del Garante sui cookie). */}
          <button type="button" className="btn btn--primario" onClick={() => save({ necessary: true, analytics: false, marketing: false })}>
            {t("sito.cookie.solo_necessari")}
          </button>
          <button type="button" className="btn btn--primario" onClick={() => save({ necessary: true, analytics: true, marketing: true })}>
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
