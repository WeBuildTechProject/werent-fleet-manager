import { ambienteSito } from "@/lib/ambiente";

/**
 * Nastro in cima a ogni pagina, solo nell'anteprima (ANTEPRIMA=1): chi guarda deve sapere che i prezzi sono quelli veri
 * ma le prenotazioni sono di prova (decisione del responsabile del 14/12/2026).
 */
export function NastroAnteprima() {
  if (!ambienteSito().anteprima) return null;
  return (
    <div
      role="note"
      className="bg-[#0a0d0c] px-4 py-1.5 text-center text-[12.5px] leading-snug text-[#c5ccc8]"
    >
      Anteprima del nuovo sito — prezzi veri, prenotazioni di prova
    </div>
  );
}
