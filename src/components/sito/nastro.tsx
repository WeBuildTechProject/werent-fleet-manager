import { useLingua } from "@/i18n/contesto";
import testiItaliani from "@/i18n/sito/it.json";
import { ambienteSito } from "@/lib/ambiente";

/**
 * Nastro in cima a ogni pagina, solo nell'anteprima (ANTEPRIMA=1): chi guarda deve sapere che i prezzi sono quelli veri
 * ma le prenotazioni sono di prova (decisione del responsabile del 14/12/2026). Nelle pagine nuove è nella lingua della
 * pagina; in quelle di prima (solo italiano) il testo italiano.
 */
export function NastroAnteprima() {
  const { t } = useLingua();
  if (!ambienteSito().anteprima) return null;
  const testo = t("sito.anteprima.nastro") || testiItaliani["sito.anteprima.nastro"];
  return (
    <div className="nastro-prova" role="note">
      <span>{testo}</span>
    </div>
  );
}
