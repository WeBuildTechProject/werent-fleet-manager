import { ambienteSito } from "@/lib/ambiente";
import { branches, company } from "@/lib/company";
import { GOOGLE_REVIEWS_URL, TRUSTPILOT_REVIEWS_URL } from "@/components/reviews-carousel";

/**
 * Infrastruttura SEO condivisa: URL assoluto del sito, e costruttori di dati
 * strutturati JSON-LD (Organization, AutoRental per sede, FAQPage,
 * BreadcrumbList) usati da __root.tsx e dalle singole pagine. Un'unica fonte
 * di verità, coerente coi dati reali in company.ts/branches.
 */
// (P0, 14/12/2026) L'indirizzo viene dalla variabile SITE_URL (ripiego https://www.werentsrl.com): così canonical,
// hreflang e dati strutturati dell'anteprima puntano all'anteprima. Nel browser lo stesso valore scritto dal server.
export function siteUrl(): string {
  return ambienteSito().siteUrl;
}

/** Costruisce un URL assoluto a partire da un path che parte con "/". */
export function absoluteUrl(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Coordinate geografiche per sede (per JSON-LD AutoRental). (revisione del 15/12/2026, M7) Niente orari: quelli veri li
 * tiene il gestionale (`openingHours` di /config, mostrati nella pagina della sede) e cambiano senza ripubblicare il sito.
 */
const BRANCH_GEO: Record<string, { lat: number; lng: number }> = {
  cagliari: { lat: 39.2515, lng: 9.0543 },
  olbia: { lat: 40.8987, lng: 9.5175 },
  linate: { lat: 45.4494, lng: 9.2769 },
};

/** Pagina di ogni sede, con il codice dell'aeroporto usato dal gestionale. */
const PAGINA_SEDE: Record<string, string> = { cagliari: "/sedi/cag", olbia: "/sedi/olb", linate: "/sedi/lin" };

export function buildOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteUrl()}/#organization`,
    name: company.name,
    legalName: company.name,
    url: siteUrl(),
    // (audit del 15/12/2026) Il logo in PNG da 512 px: l'icona .ico non è tra i formati che Google accetta come logo.
    logo: absoluteUrl("/icon-512.png"),
    image: absoluteUrl("/icon-512.png"),
    telephone: company.phone,
    email: company.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: "Via Stamira 10",
      addressLocality: "Cagliari",
      postalCode: "09134",
      addressRegion: "CA",
      addressCountry: "IT",
    },
    parentOrganization: {
      "@type": "Organization",
      name: company.group,
    },
    sameAs: [GOOGLE_REVIEWS_URL, TRUSTPILOT_REVIEWS_URL],
  };
}

/** Un'entità AutoRental per sede, come richiesto per l'idoneità al pacchetto locale. */
export function buildAutoRentalJsonLd() {
  return branches.map((b) => {
    const geo = BRANCH_GEO[b.id];
    return {
      "@context": "https://schema.org",
      "@type": "AutoRental",
      "@id": `${siteUrl()}/#autorental-${b.id}`,
      name: `We Rent — ${b.name}`,
      // La pagina della sede: /dove-siamo ora è un 301.
      url: absoluteUrl(PAGINA_SEDE[b.id] ?? "/sedi"),
      image: absoluteUrl("/icon-512.png"),
      telephone: b.phone,
      priceRange: "€€",
      parentOrganization: { "@id": `${siteUrl()}/#organization` },
      address: {
        "@type": "PostalAddress",
        streetAddress: b.address,
        addressLocality: b.comune,
        addressCountry: "IT",
      },
      ...(geo
        ? {
            geo: { "@type": "GeoCoordinates", latitude: geo.lat, longitude: geo.lng },
          }
        : {}),
    };
  });
}

export type FaqEntry = { q: string; a: string };

export function buildFaqJsonLd(faqs: FaqEntry[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

export type BreadcrumbEntry = { name: string; path: string };

export function buildBreadcrumbJsonLd(items: BreadcrumbEntry[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}
