/**
 * Pagina legale «accessibilita» con la grafica nuova e le 9 lingue (pacchetto P7): stesso indirizzo di prima (/accessibilita), testo
 * integrale italiano dal gestionale, sintesi nelle altre lingue. Logica comune in src/components/sito/legale.tsx.
 */
import { createFileRoute } from "@tanstack/react-router";

import { PaginaLegale } from "@/components/sito/legale";
import { LinguaProvider } from "@/i18n/contesto";
import { caricaLegale, headLegale } from "@/lib/sito/legali";

export const Route = createFileRoute("/{-$lang}/accessibilita")({
  loader: ({ params }) => caricaLegale(params.lang, "accessibilita"),
  head: ({ loaderData }) => headLegale(loaderData, "/accessibilita"),
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config, testo } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <PaginaLegale tipo="accessibilita" config={config} testo={testo} />
    </LinguaProvider>
  );
}
