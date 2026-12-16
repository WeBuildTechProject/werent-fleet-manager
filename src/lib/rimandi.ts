/**
 * Rimandi 301 delle pagine del sito di prima (ramo `main`, motore RentHub) verso quelle nuove, tutti in un posto solo.
 * Li fa `src/server.ts` prima di disegnare la pagina; le rotte di prima (`src/routes/*.tsx`) restano per la navigazione
 * dentro la pagina. (decisione del responsabile del 16/12/2026: il sito nuovo va su www.werentsrl.com)
 *
 * - Gli annunci di Google Ads e i collegamenti esterni tengono TUTTI i parametri (gclid, utm_*…), nello stesso ordine.
 * - La ricerca di prima (`/prenota?from=CAG&date_from=…`) arriva già compilata nella home nuova (`?da=CAG&dal=…`).
 * - Maiuscole e barra finale non contano: il sito di prima rispondeva anche a `/Flotta` e `/flotta/`.
 */

/** Parametri della ricerca di prima (src/lib/booking.ts) → nomi nuovi (src/lib/sito/prenotazione.ts). */
const PARAMETRI_RICERCA: Record<string, string> = {
  from: "da",
  to: "a",
  date_from: "dal",
  time_from: "oraDal",
  date_to: "al",
  time_to: "oraAl",
  promo: "codice",
};

const SEMPLICI: Record<string, string> = {
  "/flotta": "/",
  "/prenota": "/",
  "/noleggio-auto": "/",
  "/noleggio-van": "/furgoni",
  "/noleggio-veicoli-commerciali": "/furgoni",
  "/veicoli-commerciali": "/furgoni",
  "/business": "/aziende",
  "/dove-siamo": "/sedi",
  // Area clienti di prima, mai stata aperta al pubblico: alla home, come faceva il sito di prima.
  "/area-clienti": "/",
  "/area-clienti/accedi": "/",
  // Vecchio pannello dello staff, già chiuso sul sito di prima (rimandava alla home). Il gestionale vero ha il suo indirizzo.
  "/auth": "/",
  "/gestionale": "/",
};

/**
 * Quanto il browser può ricordare il rimando. Senza, un 301 resta in memoria a tempo indeterminato: se si tornasse al
 * sito di prima, chi è già passato non aprirebbe più /prenota (motore RentHub).
 */
export const CACHE_RIMANDI = "public, max-age=3600";

/** Percorso e parametri nuovi per un indirizzo del sito di prima, oppure null se non è una pagina di prima. */
export function rimandoPaginaDiPrima(url: URL, decodificato = url.pathname): string | null {
  const percorso = decodificato.toLowerCase().replace(/\/+$/, "") || "/";
  let nuovo = Object.hasOwn(SEMPLICI, percorso) ? SEMPLICI[percorso] : undefined;
  if (!nuovo && percorso.startsWith("/gestionale/")) nuovo = "/";
  if (!nuovo) return null;

  // Fasce promo e menu di prima: ?class=van|business erano furgoni e minibus.
  const classe = url.searchParams.get("class");
  if ((percorso === "/flotta" || percorso === "/prenota") && (classe === "van" || classe === "business")) nuovo = "/furgoni";

  if (percorso !== "/prenota") return nuovo + url.search;
  // Si cambiano solo i nomi: valori, ordine e codifica restano quelli arrivati (un valore sbagliato lo scarta la home).
  const parametri = url.search
    .slice(1)
    .split("&")
    .filter(Boolean)
    .map((p) => {
      const [nome = "", ...resto] = p.split("=");
      return [Object.hasOwn(PARAMETRI_RICERCA, nome) ? PARAMETRI_RICERCA[nome] : nome, ...resto].join("=");
    });
  return nuovo + (parametri.length ? `?${parametri.join("&")}` : "");
}
