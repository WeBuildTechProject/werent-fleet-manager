/**
 * (P4, 14/12/2026) La pagina di prima /veicoli-commerciali è sostituita da /furgoni (9 lingue, grafica nuova): 301 permanente, così
 * motori di ricerca e collegamenti esterni passano all'indirizzo nuovo (ANALISI-SITO §5.2).
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/veicoli-commerciali")({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/furgoni${location.searchStr ?? ""}`, statusCode: 301 });
  },
});
