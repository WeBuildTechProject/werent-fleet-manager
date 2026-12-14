/**
 * (revisione del 14/12/2026, punto medio) La pagina di prima /noleggio-veicoli-commerciali (atterraggio Google Ads,
 * «assistenza 24/7») è sostituita da /furgoni: 301 permanente, parametri (gclid, utm) compresi.
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/noleggio-veicoli-commerciali")({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/furgoni${location.searchStr ?? ""}`, statusCode: 301 });
  },
});
