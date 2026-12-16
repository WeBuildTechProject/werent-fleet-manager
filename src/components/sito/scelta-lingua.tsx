/**
 * Scelta della lingua (testata, piè, cassetto), come `menuLingueHTML` della demo: elenco delle 9 lingue, ognuna col
 * suo nome scritto nella sua lingua. Ogni voce è un collegamento vero alla stessa pagina nell'altra lingua (gli
 * indirizzi decidono la lingua: /en/..., /ar/...), quindi funziona anche senza JavaScript e i motori lo seguono.
 */
import { useEffect, useId, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";

import { useLingua } from "@/i18n/contesto";
import { LINGUE, indirizzoInLingua, percorsoInLingua } from "@/i18n/lingue";

import { useAvviso } from "./avviso";
import { Icona } from "./icona";

const SEGNO_AVVISO = "wr_avviso_lingua";

export function SceltaLingua({ dove }: { dove: "testata" | "piede" | "cassetto" }) {
  const { t, info } = useLingua();
  const { mostra } = useAvviso();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [aperto, setAperto] = useState(false);
  const id = useId();
  const radice = useRef<HTMLDivElement>(null);
  const pulsante = useRef<HTMLButtonElement>(null);

  // Dopo il cambio di lingua (la pagina si ricarica) un avviso conferma la lingua nuova, come nella demo.
  useEffect(() => {
    if (dove !== "testata") return;
    try {
      if (sessionStorage.getItem(SEGNO_AVVISO)) {
        sessionStorage.removeItem(SEGNO_AVVISO);
        const testo = t("lingue.avviso");
        if (testo) mostra(testo);
      }
    } catch {
      /* memoria della sessione non disponibile: niente avviso */
    }
  }, [dove, mostra, t]);

  useEffect(() => {
    if (!aperto) return;
    const fuori = (e: PointerEvent) => {
      if (radice.current && !radice.current.contains(e.target as Node)) setAperto(false);
    };
    document.addEventListener("pointerdown", fuori);
    return () => document.removeEventListener("pointerdown", fuori);
  }, [aperto]);

  const voci = () =>
    Array.from(radice.current?.querySelectorAll<HTMLAnchorElement>(".lingue__voce") ?? []);
  const apri = (fuoco?: "attuale" | "primo" | "ultimo") => {
    setAperto(true);
    requestAnimationFrame(() => {
      const v = voci();
      const el =
        fuoco === "primo"
          ? v[0]
          : fuoco === "ultimo"
            ? v[v.length - 1]
            : v.find((x) => x.getAttribute("aria-current"));
      el?.focus();
    });
  };

  return (
    <div
      ref={radice}
      className={`lingue lingue--${dove}`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && aperto) {
          e.stopPropagation();
          setAperto(false);
          pulsante.current?.focus();
        } else if (aperto && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
          e.preventDefault();
          const v = voci();
          const i = v.indexOf(document.activeElement as HTMLAnchorElement);
          const prossimo =
            e.key === "ArrowDown" ? (i + 1) % v.length : (i - 1 + v.length) % v.length;
          v[prossimo]?.focus();
        }
      }}
    >
      <button
        ref={pulsante}
        type="button"
        className={`lingue__pulsante${dove === "testata" ? " testata__link testata__lingua" : ""}`}
        aria-haspopup="true"
        aria-expanded={aperto}
        aria-controls={id}
        onClick={() => (aperto ? setAperto(false) : apri())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            apri("primo");
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            apri("ultimo");
          }
        }}
      >
        <Icona nome="globo" />
        <span className="lingue__sigla">{info.codice.toUpperCase()}</span>{" "}
        {dove === "testata" ? null : (
          <span className="lingue__nome" lang={info.tag} dir={info.dir}>
            {info.nome}
          </span>
        )}
        {/* Nome per i lettori di schermo: il testo a vista più «Lingua» (audit del 15/12/2026, WCAG 2.5.3). */}
        <span className="sr"> {t("lingue.scegli")}</span>
      </button>
      <ul className="lingue__elenco" id={id} hidden={!aperto}>
        {LINGUE.map((l) => {
          const attuale = l.codice === info.codice;
          return (
            <li key={l.codice}>
              <a
                href={percorsoInLingua(pathname, l.codice)}
                className="lingue__voce"
                lang={l.tag}
                hrefLang={l.tag}
                aria-current={attuale ? "true" : undefined}
                onClick={(e) => {
                  if (attuale) {
                    e.preventDefault();
                    setAperto(false);
                    return;
                  }
                  try {
                    sessionStorage.setItem(SEGNO_AVVISO, "1");
                  } catch {
                    /* niente avviso dopo il cambio */
                  }
                  // (controllo di qualità del 16/12/2026, n. 1) Clic normale: si apre la stessa pagina con gli stessi
                  // parametri (prenotazione in corso, link di gestione, campagne). L'href resta pulito: i codici del
                  // link non entrano mai nei collegamenti scritti nella pagina. Con Ctrl, Maiusc o rotella si apre
                  // l'href pulito, come prima.
                  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  const { search, hash } = window.location;
                  if (!search && !hash) return;
                  e.preventDefault();
                  window.location.assign(indirizzoInLingua(pathname, l.codice, search, hash));
                }}
              >
                <span dir={l.dir}>{l.nome}</span>
                {attuale ? <Icona nome="check" /> : null}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
