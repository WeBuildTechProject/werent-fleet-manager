import { TESTI_ERRORE } from "@/i18n/errori";
import { infoLingua, percorsoInLingua, type Lingua } from "@/i18n/lingue";

/**
 * Pagina di errore quando non funziona nemmeno il rendering del server: HTML da solo, nella lingua dell'indirizzo (audit
 * del 15/12/2026: prima era solo in inglese). Niente script: «Riprova» è un collegamento alla stessa pagina.
 */
export function renderErrorPage(lingua: Lingua = "it"): string {
  const t = TESTI_ERRORE[lingua];
  const info = infoLingua(lingua);
  return `<!doctype html>
<html lang="${info.tag}" dir="${info.dir}">
  <head>
    <meta charset="utf-8" />
    <title>${t.titoloErrore} · WeRent</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 16px/1.5 system-ui, -apple-system, sans-serif; background: #fff; color: #1b211e; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; box-sizing: border-box; }
      main { max-width: 30rem; width: 100%; text-align: center; }
      h1 { font-size: 1.5rem; margin: 0 0 0.5rem; }
      p { color: #4b5563; margin: 0 0 1.5rem; }
      .azioni { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a { padding: 0.75rem 1.25rem; border-radius: 0.375rem; text-decoration: none; border: 1px solid #1b211e; color: #1b211e; }
      a:first-child { background: #1b211e; color: #fff; }
    </style>
  </head>
  <body>
    <main>
      <h1>${t.titoloErrore}</h1>
      <p>${t.testoErrore}</p>
      <div class="azioni">
        <a href="">${t.riprova}</a>
        <a href="${percorsoInLingua("/contatti", lingua)}">${t.contatti}</a>
      </div>
    </main>
  </body>
</html>`;
}
