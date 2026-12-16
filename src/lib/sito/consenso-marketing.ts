/**
 * Consenso a ricevere offerte (decisione del responsabile del 16/12/2026): vale solo dopo la conferma via email, che il
 * gestionale non fa ancora. Finché l'interruttore è spento la casella non si vede in nessuna pagina e al gestionale non
 * parte mai un «sì». PER RIACCENDERLO, quando il gestionale manda l'email di conferma: `true` qui sotto, una riga sola.
 */
export const CONSENSO_MARKETING_ATTIVO: boolean = false;

/** Ultimo controllo prima dell'invio, nel server del sito: anche una pagina rimasta aperta da prima non manda un «sì». */
export const consensoDaMandare = (scelto: boolean, attivo = CONSENSO_MARKETING_ATTIVO): boolean => attivo && scelto;

/** Nell'area cliente chi ha già detto sì deve poterlo togliere sempre: a lui la casella resta, agli altri no. */
export const mostraConsensoProfilo = (giaDato: boolean, attivo = CONSENSO_MARKETING_ATTIVO): boolean => attivo || giaDato;

/** Dichiarazioni del check-in (arrivano dal gestionale): via quelle facoltative sulle offerte. Le obbligatorie restano. */
export const dichiarazioneMostrata = (d: { key: string; title: string; required: boolean }, attivo = CONSENSO_MARKETING_ATTIVO): boolean =>
  attivo || d.required || !/marketing|offert|promozion|newsletter/i.test(`${d.key} ${d.title}`);
