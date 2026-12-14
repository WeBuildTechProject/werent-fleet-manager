import { useEffect, useRef } from "react";

/**
 * Verifica «non sono un robot» di Cloudflare Turnstile.
 * (P5, 14/12/2026) Nel percorso nuovo la chiave pubblica arriva dal gestionale (`/config.turnstileSiteKey`, prop
 * `siteKey`) e il gettone lo verifica il gestionale; senza chiave nessun riquadro. Il percorso di prima (/prenota)
 * usa ancora la chiave della pagina qui sotto.
 * Si accende solo quando esistono tutte e due le chiavi: `VITE_TURNSTILE_SITE_KEY` (questa pagina) e
 * `TURNSTILE_SECRET_KEY` (server, vedi src/lib/antispam.server.ts). Senza la chiave della pagina il componente non
 * carica nulla da Cloudflare e non mostra nulla.
 */
export const TURNSTILE_SITE_KEY: string = import.meta.env["VITE_TURNSTILE_SITE_KEY"] ?? "";

type TurnstileApi = {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      language?: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("turnstile"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export function Turnstile({
  lang,
  onToken,
  siteKey = TURNSTILE_SITE_KEY,
  className = "min-h-[65px]",
}: {
  lang: string;
  onToken: (token: string | null) => void;
  siteKey?: string | null;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;
  useEffect(() => {
    if (!siteKey) return;
    let id: string | null = null;
    let gone = false;
    void loadScript()
      .then(() => {
        if (gone || !box.current || !window.turnstile) return;
        id = window.turnstile.render(box.current, {
          sitekey: siteKey,
          language: lang,
          callback: (token) => cb.current(token),
          "expired-callback": () => cb.current(null),
          "error-callback": () => cb.current(null),
        });
      })
      .catch(() => cb.current(null));
    return () => {
      gone = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [lang, siteKey]);
  if (!siteKey) return null;
  return <div ref={box} className={className} data-testid="turnstile" />;
}
