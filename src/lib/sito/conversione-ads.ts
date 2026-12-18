/**
 * Conversione «prenotazione» di Google Ads: UNICO punto dove si scrivono ID ed etichetta (incarico della notte 16-17/12/2026).
 * Non sono segreti: finiscono comunque nel codice della pagina. Si leggono in compilazione: per accenderla si scrivono qui
 * tutti e due, si fa il commit e si ripubblica il sito (docs/conversione-google-ads.md).
 * Spenta finché manca uno dei due o la forma non è giusta: allora a Google Ads non parte nessun evento di acquisto.
 * Il «purchase» di GA4 non dipende da qui.
 */
export const CONVERSIONE_ADS: { id: string | null; etichetta: string | null } = {
  /** Account Google Ads della conversione, forma AW-1234567890. */
  // (18/12/2026, richiesta A2 di Alessio Biddiri, che segue gli annunci) Azione «Prenotazione sito», principale
  // nell'account. Regola fissa: ID ed etichetta non si cambiano mai.
  id: "AW-11360633325",
  /** Etichetta della conversione «prenotazione», come la dà Google Ads (lettere, cifre, - e _). */
  etichetta: "7kGKCPCOpbMdEO2Dlqkq",
};

/** Destinazione `send_to` della conversione («AW-…/etichetta»), oppure null = spenta. */
export function destinazioneConversione(c: { id: unknown; etichetta: unknown }): { account: string; sendTo: string } | null {
  const id = typeof c.id === "string" ? c.id.trim() : "";
  const etichetta = typeof c.etichetta === "string" ? c.etichetta.trim() : "";
  if (!/^AW-\d{6,15}$/.test(id) || !/^[A-Za-z0-9_-]{8,40}$/.test(etichetta)) return null;
  return { account: id, sendTo: `${id}/${etichetta}` };
}

export const CONVERSIONE = destinazioneConversione(CONVERSIONE_ADS);
