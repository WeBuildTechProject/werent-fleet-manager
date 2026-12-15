/**
 * Piè di pagina del sito nuovo (`disegnaPiede` della demo): colonne, dati legali della società, note legali, lingua.
 * Dati della società da src/lib/company.ts (unica fonte del sito), non dalla demo. Niente app né social: non ci sono
 * ancora (l'app è «in preparazione»).
 */
import { useLingua } from "@/i18n/contesto";
import { company } from "@/lib/company";

import { PreferenzeCookie } from "./banner-cookie";
import { COLONNE_PIEDE, LEGALI, hrefVoce, testoVoce } from "./menu";
import { SceltaLingua } from "./scelta-lingua";
import { RecapitiSedi } from "./sedi";

export function Piede() {
  const { t, percorso } = useLingua();
  return (
    <footer className="piede">
      <div className="contenitore piede__griglia">
        {COLONNE_PIEDE.map((c) => (
          <div key={c.titolo}>
            <h2>{t(c.titolo)}</h2>
            <ul>
              {c.voci.map((v) => (
                <li key={v.chiave}>
                  <a href={hrefVoce(v.href, percorso)}>{testoVoce(v.chiave, t)}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="contenitore piede__fascia">
        <img src="/img/werent-logo-scuro.svg" alt="WeRent" width="112" height="29" loading="lazy" />
        {/* La demo metteva qui i bollini degli store: l'app non c'è ancora, quindi solo «In arrivo». */}
        <a href={percorso("/app")}>
          <strong>{t("p_app")}</strong>
          <span className="etichetta-prossimamente">{t("in_arrivo")}</span>
        </a>
      </div>
      <div className="contenitore piede__fondo">
        <p className="piede__copy">
          <span>
            <bdi dir="ltr" suppressHydrationWarning>
              © {new Date().getFullYear()} {company.name}
            </bdi>
          </span>
          <span>
            {t("disegnaPiede.sede_legale")} <bdi dir="ltr">{company.legalAddress}</bdi>
          </span>
          <span>
            {t("disegnaPiede.p_iva")} <bdi dir="ltr">IT{company.vat}</bdi>
          </span>
        </p>
        <RecapitiSedi />
        <SceltaLingua dove="piede" />
        <nav className="piede__legali" aria-label={t("disegnaPiede.note_legali")}>
          {LEGALI.map((l) => (
            <a key={l.chiave} href={percorso(l.href)}>
              {t(l.chiave)}
            </a>
          ))}
          <PreferenzeCookie />
        </nav>
      </div>
    </footer>
  );
}
