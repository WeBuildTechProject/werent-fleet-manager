/**
 * (revisione del 14/12/2026, punto medio) La pagina di prima /noleggio-van (atterraggio Google Ads, «assistenza 24/7»)
 * è sostituita da /furgoni (9 lingue, dati del gestionale): 301 permanente, parametri (gclid, utm) compresi.
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/noleggio-van")({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/furgoni${location.searchStr ?? ""}`, statusCode: 301 });
  },
});
