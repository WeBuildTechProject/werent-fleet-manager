/**
 * (revisione del 14/12/2026, punto medio) La pagina di prima /noleggio-auto (atterraggio Google Ads) diceva numeri che il
 * gestionale non conferma («48 ore», «supplemento 21-24 anni», «assistenza 24/7»): ora è un 301 alla home nuova, che
 * prende regole e prezzi dal gestionale. I parametri (gclid, utm) restano nell'indirizzo.
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/noleggio-auto")({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/${location.searchStr ?? ""}`, statusCode: 301 });
  },
});
