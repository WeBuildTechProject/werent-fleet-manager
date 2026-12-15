/**
 * sitemap.xml generata (pacchetto P2, 14/12/2026): prima era il file fisso public/sitemap.xml, solo in italiano.
 * Le pagine nuove compaiono in tutte le 9 lingue con i collegamenti hreflang; le pagine di prima restano solo in
 * italiano, con gli stessi indirizzi, frequenze e priorità di prima. L'indirizzo del sito viene da SITE_URL.
 */
import { LINGUE, percorsoInLingua } from "@/i18n/lingue";
import { ARTICOLI, CATEGORIE } from "@/lib/sito/aiuto";

type Voce = { percorso: string; frequenza: "weekly" | "monthly" | "yearly"; priorita: string };

/** Pagine rifatte con le 9 lingue (si allunga a ogni pacchetto P4, P5...). */
export const PAGINE_MULTILINGUA: Voce[] = [
  { percorso: "/", frequenza: "weekly", priorita: "1.0" },
  { percorso: "/furgoni", frequenza: "weekly", priorita: "0.9" },
  { percorso: "/mensile", frequenza: "monthly", priorita: "0.7" },
  { percorso: "/aziende", frequenza: "monthly", priorita: "0.7" },
  { percorso: "/sedi", frequenza: "monthly", priorita: "0.8" },
  // Le sedi del gestionale con il codice dell'aeroporto (src/components/sito/sedi.tsx); una sede nuova si aggiunge qui.
  { percorso: "/sedi/cag", frequenza: "monthly", priorita: "0.8" },
  { percorso: "/sedi/olb", frequenza: "monthly", priorita: "0.8" },
  { percorso: "/sedi/lin", frequenza: "monthly", priorita: "0.8" },
  { percorso: "/contatti", frequenza: "monthly", priorita: "0.6" },
  { percorso: "/chi-siamo", frequenza: "monthly", priorita: "0.5" },
  { percorso: "/lavora-con-noi", frequenza: "monthly", priorita: "0.4" },
  { percorso: "/partner", frequenza: "monthly", priorita: "0.4" },
  { percorso: "/first", frequenza: "monthly", priorita: "0.3" },
  { percorso: "/app", frequenza: "monthly", priorita: "0.3" },
  { percorso: "/checkin", frequenza: "monthly", priorita: "0.5" },
  // (P7) Centro aiuto: pagina principale, 9 categorie e 33 articoli (src/lib/sito/aiuto.ts).
  { percorso: "/aiuto", frequenza: "monthly", priorita: "0.6" },
  ...CATEGORIE.map((c) => ({ percorso: `/aiuto/cat/${c.id}`, frequenza: "monthly" as const, priorita: "0.4" })),
  ...ARTICOLI.map((a) => ({ percorso: `/aiuto/${a.id}`, frequenza: "monthly" as const, priorita: "0.4" })),
  // (P7) Pagine legali in 9 lingue. Privacy e cookie restano noindex come prima: fuori dalla sitemap.
  { percorso: "/condizioni-generali", frequenza: "yearly", priorita: "0.3" },
  { percorso: "/termini-e-condizioni", frequenza: "yearly", priorita: "0.3" },
  { percorso: "/accessibilita", frequenza: "yearly", priorita: "0.2" },
];

/**
 * Pagine nuove con indirizzi variabili, fuori dalla sitemap (percorso di prenotazione, esito, prenotazione: noindex)
 * ma con la grafica nuova: le riconosce il guscio (src/routes/__root.tsx).
 */
export const PREFISSI_MULTILINGUA = ["/prenota/", "/prenotazione/", "/sedi/", "/aiuto/", "/area/", "/checkin/"] as const;

/** (P6, P7, P8) Pagine nuove fuori dalla sitemap (noindex), con la grafica nuova. */
const ALTRE_NUOVE = ["/gestisci", "/privacy-policy", "/cookie-policy", "/accedi", "/registrati", "/area", "/area-riservata"];

const PERCORSI_MULTILINGUA = new Set(PAGINE_MULTILINGUA.map((p) => p.percorso));
/** Percorso senza lingua di una pagina nuova? */
export function ePaginaMultilingua(percorso: string): boolean {
  return (
    PERCORSI_MULTILINGUA.has(percorso) ||
    ALTRE_NUOVE.includes(percorso) ||
    PREFISSI_MULTILINGUA.some((x) => percorso.startsWith(x))
  );
}

/**
 * Pagine di prima, solo in italiano. (revisione del 14/12/2026, punto medio) Vuota: /flotta, /prenota, /noleggio-auto,
 * /noleggio-van e /noleggio-veicoli-commerciali dicevano numeri che il gestionale non conferma e ora sono 301 verso le
 * pagine nuove (src/routes/*.tsx); un indirizzo che risponde 301 non va nella sitemap.
 */
export const PAGINE_SOLO_ITALIANO: Voce[] = [];

/** Pagine di prima diventate 301 (fuori dalla sitemap): le controlla la prova della sitemap. */
export const PAGINE_DI_PRIMA_RIMANDATE = [
  "/flotta",
  "/prenota",
  "/noleggio-auto",
  "/noleggio-van",
  "/noleggio-veicoli-commerciali",
  "/business",
  "/dove-siamo",
  "/veicoli-commerciali",
] as const;

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function creaSitemap(siteUrl: string): string {
  const url = (p: string) => esc(`${siteUrl}${p}`);
  const righe: string[] = [];
  for (const v of PAGINE_MULTILINGUA) {
    const alternativi = [
      ...LINGUE.map(
        (l) =>
          `    <xhtml:link rel="alternate" hreflang="${l.tag}" href="${url(percorsoInLingua(v.percorso, l.codice))}"/>`,
      ),
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${url(percorsoInLingua(v.percorso, "it"))}"/>`,
    ].join("\n");
    for (const l of LINGUE) {
      righe.push(`  <url>
    <loc>${url(percorsoInLingua(v.percorso, l.codice))}</loc>
${alternativi}
    <changefreq>${v.frequenza}</changefreq>
    <priority>${v.priorita}</priority>
  </url>`);
    }
  }
  for (const v of PAGINE_SOLO_ITALIANO) {
    righe.push(`  <url>
    <loc>${url(v.percorso)}</loc>
    <changefreq>${v.frequenza}</changefreq>
    <priority>${v.priorita}</priority>
  </url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${righe.join("\n")}
</urlset>
`;
}
