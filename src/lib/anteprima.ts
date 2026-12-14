/**
 * Cancello dell'anteprima del nuovo sito (pacchetto P0, ANALISI-SITO §5.1 punto 1 e §5.5).
 *
 * Con la variabile `ANTEPRIMA` = "1" (la mette solo `deploy/pubblica-anteprima-auto.ps1`):
 * - ogni richiesta deve portare il gettone di Cloudflare Access valido, altrimenti 403 con il segno
 *   `anteprima-riservata` (lo cerca lo script di pubblicazione per capire che l'anteprima è chiusa);
 * - ogni risposta dice ai motori di ricerca di non indicizzare (`X-Robots-Tag`) e `robots.txt` chiude tutto.
 * Senza `ANTEPRIMA` niente cambia rispetto a prima (stesso robots.txt del sito vero).
 */
import { elencoAud, verificaGettoneAccess, type OpzioniVerifica } from "./access-jwt";
import { anteprimaAttiva, normalizzaSiteUrl, variabileServer } from "./ambiente";

export const SEGNO_ANTEPRIMA = "anteprima-riservata";
export const ROBOTS_NOINDEX = "noindex, nofollow";

/** robots.txt del sito vero: lo stesso testo che prima stava in public/robots.txt (indirizzo del sito dall'ambiente). */
export function robotsSitoVero(siteUrl: string): string {
  return `User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: Twitterbot
Allow: /

User-agent: facebookexternalhit
Allow: /

User-agent: *
Allow: /
Disallow: /gestionale
Disallow: /auth
Disallow: /area-clienti

Sitemap: ${siteUrl}/sitemap.xml
`;
}

export const ROBOTS_ANTEPRIMA = "User-agent: *\nDisallow: /\n";

export function rispostaRobots(env?: unknown): Response {
  const anteprima = anteprimaAttiva(env);
  const testo = anteprima
    ? ROBOTS_ANTEPRIMA
    : robotsSitoVero(normalizzaSiteUrl(variabileServer("SITE_URL", env)));
  const headers = new Headers({
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "public, max-age=3600",
  });
  if (anteprima) headers.set("x-robots-tag", ROBOTS_NOINDEX);
  return new Response(testo, { status: 200, headers });
}

export function paginaAnteprimaRiservata(): Response {
  const html = `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Anteprima riservata · WeRent</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #0f1412; color: #c5ccc8; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
      main { max-width: 30rem; text-align: center; }
      h1 { color: #fff; font-size: 1.4rem; margin: 0 0 .5rem; }
      p { margin: 0 0 .5rem; }
    </style>
  </head>
  <body>
    <main id="${SEGNO_ANTEPRIMA}" data-segno="${SEGNO_ANTEPRIMA}">
      <h1>Anteprima riservata allo staff WeRent</h1>
      <p>Per entrare serve l'accesso di Cloudflare Access con un indirizzo email autorizzato.</p>
      <p lang="en">Staff-only preview of the new WeRent website.</p>
    </main>
  </body>
</html>`;
  return new Response(html, {
    status: 403,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": ROBOTS_NOINDEX,
    },
  });
}

/**
 * Controllo d'ingresso: null = si prosegue, altrimenti la risposta 403. Solo con ANTEPRIMA=1.
 * Senza ACCESS_TEAM l'anteprima resta chiusa a tutti (meglio chiusa che aperta per sbaglio).
 */
export async function cancelloAnteprima(
  request: Request,
  env?: unknown,
  prove?: Pick<OpzioniVerifica, "ora" | "prendiChiavi">,
): Promise<Response | null> {
  if (!anteprimaAttiva(env)) return null;
  const team = (variabileServer("ACCESS_TEAM", env) ?? "").trim();
  const esito = await verificaGettoneAccess(request.headers.get("cf-access-jwt-assertion"), {
    team,
    aud: elencoAud(variabileServer("ACCESS_AUD", env)),
    ...prove,
  });
  if (esito.ok) return null;
  // Nel registro del Worker solo il motivo, mai il gettone né l'email.
  console.warn(`anteprima: accesso rifiutato (${esito.motivo})`);
  return paginaAnteprimaRiservata();
}

/** Su tutte le risposte dell'anteprima: niente indicizzazione. */
export function conNoindex(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("x-robots-tag", ROBOTS_NOINDEX);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
