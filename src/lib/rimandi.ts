/**
 * Rimandi 301 delle pagine del sito di prima (ramo `main`, motore RentHub) verso quelle nuove, tutti in un posto solo.
 * Li fa `src/server.ts` prima di disegnare la pagina; le rotte di prima (`src/routes/*.tsx`) restano per la navigazione
 * dentro la pagina. (decisione del responsabile del 16/12/2026: il sito nuovo va su www.werentsrl.com)
 *
 * - Gli annunci di Google Ads e i collegamenti esterni tengono TUTTI i parametri (gclid, utm_*, ref, class…), nello
 *   stesso ordine.
 * - La ricerca di prima (`/prenota?from=CAG&date_from=…`) arriva già compilata nella pagina nuova (`?da=CAG&dal=…`).
 * - Maiuscole e barra finale non contano: il sito di prima rispondeva anche a `/Flotta` e `/flotta/`.
 *
 * (18/12/2026, richiesta A4 di Alessio Biddiri, che segue gli annunci) Chi arriva da un annuncio trova la sede già
 * scelta: `/prenota?from=LIN` va alla pagina della sede, gli annunci in inglese a quella inglese, i furgoni a
 * `/furgoni?da=<sede>`. **Nessuna riga di questa tabella si toglie mai**: gli annunci in corso puntano qui.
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

/** Sedi degli annunci: le sole con una pagina `/sedi/<codice>`. */
const SEDI_ANNUNCI = new Set(["CAG", "LIN", "OLB"]);
/** Parole che negli annunci in inglese stanno in `utm_content` o in `ref` (elenco di Alessio Biddiri, 18/12/2026). */
const PAROLE_INGLESI = new Set(["eng", "cancel", "debitcard", "shuttle", "rates", "noqueues"]);

const SEMPLICI: Record<string, string> = {
  "/flotta": "/",
  "/prenota": "/",
  "/prenotazione": "/",
  "/noleggio-auto": "/",
  "/offerte": "/",
  "/werent": "/",
  "/noleggio-van": "/furgoni",
  "/noleggio-veicoli-commerciali": "/furgoni",
  "/veicoli-commerciali": "/furgoni",
  "/business": "/aziende",
  "/dove-siamo": "/",
  "/milano/linate": "/sedi/lin",
  "/noleggio-auto/lin-aeroporto": "/sedi/lin",
  "/milan/linate": "/en/sedi/lin",
  "/noleggio-auto/cag-aeroporto": "/sedi/cag",
  "/werent/cagliari": "/sedi/cag",
  // Area clienti di prima, mai stata aperta al pubblico: alla home, come faceva il sito di prima.
  "/area-clienti": "/",
  "/area-clienti/accedi": "/",
  // Vecchio pannello dello staff, già chiuso sul sito di prima (rimandava alla home). Il gestionale vero ha il suo indirizzo.
  "/auth": "/",
  "/gestionale": "/",
};

/** Pagine dei furgoni di una città: alla pagina furgoni con la sede già scelta. */
const FURGONI_SEDE: Record<string, string> = { "/furgoni/cagliari": "CAG", "/furgoni/linate": "LIN" };

/**
 * Quanto il browser può ricordare il rimando. Senza, un 301 resta in memoria a tempo indeterminato: se si tornasse al
 * sito di prima, chi è già passato non aprirebbe più /prenota (motore RentHub).
 */
export const CACHE_RIMANDI = "public, max-age=3600";

const valori = (url: URL, nome: string) => url.searchParams.getAll(nome).map((v) => v.toLowerCase());

/** Annuncio in inglese: una delle parole dell'elenco, intera, in `utm_content` o in `ref` (`lin_eng_rsa` sì, `engine` no). */
function annuncioInglese(url: URL): boolean {
  return [...valori(url, "utm_content"), ...valori(url, "ref")].some((v) => v.split(/[^a-z0-9]+/).some((p) => PAROLE_INGLESI.has(p)));
}

/** I parametri come sono arrivati, cambiando solo i nomi di quelli della ricerca di prima: valori, ordine e codifica restano. */
function conNomiNuovi(search: string): string[] {
  return search
    .slice(1)
    .split("&")
    .filter(Boolean)
    .map((p) => {
      const [nome = "", ...resto] = p.split("=");
      return [Object.hasOwn(PARAMETRI_RICERCA, nome) ? PARAMETRI_RICERCA[nome] : nome, ...resto].join("=");
    });
}

const conParametri = (percorso: string, parametri: string[]) => percorso + (parametri.length ? `?${parametri.join("&")}` : "");

/** Percorso e parametri nuovi per un indirizzo del sito di prima, oppure null se non è una pagina di prima. */
export function rimandoPaginaDiPrima(url: URL, decodificato = url.pathname): string | null {
  const percorso = decodificato.toLowerCase().replace(/\/+$/, "") || "/";

  if (Object.hasOwn(FURGONI_SEDE, percorso)) {
    const resto = url.search.slice(1).split("&").filter((p) => p && !/^(da|from)(=|$)/.test(p));
    return conParametri("/furgoni", [`da=${FURGONI_SEDE[percorso]}`, ...resto]);
  }

  let nuovo = Object.hasOwn(SEMPLICI, percorso) ? SEMPLICI[percorso] : undefined;
  if (!nuovo && percorso.startsWith("/gestionale/")) nuovo = "/";
  if (!nuovo) return null;

  // «Mensile» negli annunci dei furgoni: alla pagina del noleggio mensile.
  if (nuovo === "/furgoni" && valori(url, "ref").includes("mensile")) nuovo = "/mensile";

  if (percorso !== "/prenota" && percorso !== "/flotta") return nuovo + url.search;

  // Fasce promo e menu di prima: ?class=van|business erano furgoni e minibus («business» negli annunci vuol dire furgone).
  const classe = url.searchParams.get("class");
  const furgoni = classe === "van" || classe === "business";
  if (percorso === "/flotta") return (furgoni ? "/furgoni" : "/") + url.search;

  // `/prenota`: alla pagina della sede dell'annuncio (o alla home se la sede non c'è), in inglese per gli annunci inglesi.
  const parametri = conNomiNuovi(url.search);
  const sede = (new URLSearchParams(parametri.join("&")).get("da") ?? "").toUpperCase();
  const lingua = annuncioInglese(url) ? "/en" : "";
  const pagina = furgoni ? `${lingua}/furgoni` : SEDI_ANNUNCI.has(sede) ? `${lingua}/sedi/${sede.toLowerCase()}` : lingua || "/";
  return conParametri(pagina, parametri);
}
