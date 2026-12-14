/**
 * (revisione del 14/12/2026, punto medio) La pagina di prenotazione di prima /prenota («cancellazione gratuita fino a
 * 48h» nella descrizione e nei bollini, motori RentHub e demo) è sostituita dal percorso nuovo, che parte dalla ricerca
 * della home e prende sedi, regole e prezzi dal gestionale (/prenota/auto…): 301 permanente alla home, parametri
 * (gclid, utm) compresi. Le pagine del percorso nuovo sono /prenota/<passo> ({-$lang}/prenota.$passo.tsx).
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

import { parseBookingSearch } from "@/lib/booking";

export const Route = createFileRoute("/prenota")({
  // Tenuto per i componenti di prima che leggono la ricerca di /prenota (components/booking/prenota-*-page.tsx).
  validateSearch: (search: Record<string, unknown>) => parseBookingSearch(search),
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/${location.searchStr ?? ""}`, statusCode: 301 });
  },
});
