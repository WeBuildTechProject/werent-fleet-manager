/**
 * (revisione del 14/12/2026, punto medio) La pagina di prima /flotta («200 km/giorno», categorie e numeri della demo) è
 * sostituita dalle pagine nuove, con i veicoli e le regole del gestionale: 301 permanente verso la più vicina,
 * /furgoni per i van e i veicoli commerciali (`?class=van|business` delle fasce promo di prima), la home per il resto.
 * I parametri restano nell'indirizzo.
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/flotta")({
  // Tenuto per i collegamenti di prima con ?class=… (componenti del sito vecchio).
  validateSearch: (search: Record<string, unknown>): { class?: string } =>
    typeof search["class"] === "string" ? { class: search["class"] as string } : {},
  beforeLoad: ({ location, search }) => {
    const furgoni = search.class === "van" || search.class === "business";
    throw redirect({
      href: `${furgoni ? "/furgoni" : "/"}${location.searchStr ?? ""}`,
      statusCode: 301,
    });
  },
});
