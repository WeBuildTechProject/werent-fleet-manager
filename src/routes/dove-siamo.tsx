/**
 * (P4, 14/12/2026) La pagina di prima /dove-siamo è sostituita da /sedi (9 lingue, grafica nuova): 301 permanente, così
 * motori di ricerca e collegamenti esterni passano all'indirizzo nuovo (ANALISI-SITO §5.2).
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/dove-siamo")({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/sedi${location.searchStr ?? ""}`, statusCode: 301 });
  },
});
