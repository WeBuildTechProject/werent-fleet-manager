/**
 * Gruppi di chiavi che le pagine chiedono al server (vedi chiaveChiesta in risolvi.ts: «.» o «_» finale = prefisso).
 * Ogni pagina nuova aggiunge il suo gruppo: al browser arriva solo quello che serve.
 * Testi della demo (`src/i18n/<lingua>.json`) dove sono giusti per il gestionale; testi propri del sito («sito.*»,
 * `src/i18n/sito/<lingua>.json`) dove la demo dice numeri o regole diverse da quelle del gestionale
 * (docs/differenze-demo-gestionale.md).
 */

/** Testata, cassetto del menu, piè di pagina, scelta della lingua, nastro dell'anteprima, finestre «in arrivo». */
export const CHIAVI_COMUNI = [
  "salta",
  "aiuto",
  "gestisci",
  "accedi_registrati",
  "menu",
  "logo_aria",
  "in_arrivo",
  "m_",
  "p_",
  "lingue.",
  "gruppiMenu.",
  "disegnaCassetto.",
  "disegnaPiede.",
  "dati.sedi.",
  "sito.anteprima.",
  "sito.in_arrivo.",
  "sito.chiudi",
] as const;

/** Riquadro di ricerca (P4/P5). */
export const CHIAVI_RICERCA = [
  "tab_",
  "ritiro",
  "riconsegna",
  "campoSedeHTML.e_riconsegna",
  "ora_ritiro",
  "ora_riconsegna",
  "mostra_auto",
  "mostra_furgoni",
  "altra_sede",
  "ricercaHTML.",
  "err_sede",
  "err_date",
  "sede_ph",
  "sito.ricerca.",
] as const;

/** Blocchi ricorrenti delle vetrine: riquadro aiuto, servizi, prodotti. */
export const CHIAVI_BLOCCHI = [
  "sito.aiuto.",
  "sito.comune.",
  "paginaContatti.chiama",
  "in_arrivo",
] as const;

/** Home completa (P4). */
export const CHIAVI_HOME = [
  ...CHIAVI_RICERCA,
  ...CHIAVI_BLOCCHI,
  "aggiornaMeta.noleggio_auto",
  "h1_auto",
  "mottoTesti.noleggio_auto_di_qualita_a",
  "mottoHTML.il_prezzo_totale_prima_di",
  "altSfondo.immagine_illustrativa_suv_a_noleggio",
  "riquadriV4HTML.",
  "altriProdottiHTML.oltre_il_noleggio",
  "r_app_",
  "bf_btn",
  "servizi_t",
  "s_flotta",
  "s_flotta_p",
  "s_business",
  "s_business_p",
  "serviziHTML.",
  "sito.home.",
  "sito.servizi.",
] as const;

/** Furgoni (P4). */
export const CHIAVI_FURGONI = [
  ...CHIAVI_RICERCA,
  ...CHIAVI_BLOCCHI,
  "h1_furgoni",
  "mottoTesti.noleggio_furgoni_di_qualita_a",
  "mottoHTML.il_prezzo_totale_prima_di",
  "altSfondo.immagine_illustrativa_furgone_a_noleggio",
  "furgoniSezioniHTML.",
  "riquadriV4HTML.",
  "bf_btn",
  "serve_",
  "schedaAuto.",
  "plurale.posti.",
  "sito.furgoni.",
] as const;

export const CHIAVI_MENSILE = [...CHIAVI_BLOCCHI, "h1_mensile", "mottoTesti.noleggio_mensile_di_qualita_a", "sito.mensile."] as const;
export const CHIAVI_SEDI = [...CHIAVI_RICERCA, ...CHIAVI_BLOCCHI, "sedeContattoHTML.", "sito.sedi."] as const;
export const CHIAVI_CONTATTI = [...CHIAVI_BLOCCHI, "paginaContatti.", "sito.contatti.", "sito.sedi."] as const;
export const CHIAVI_CHI_SIAMO = [...CHIAVI_BLOCCHI, "paginaChiSiamo.", "sito.chi_siamo."] as const;
export const CHIAVI_LAVORA = [...CHIAVI_BLOCCHI, "paginaLavora.", "sito.lavora."] as const;
export const CHIAVI_AZIENDE = [...CHIAVI_BLOCCHI, "paginaAziende.", "h1_aziende", "sito.aziende."] as const;
export const CHIAVI_PARTNER = [...CHIAVI_BLOCCHI, "paginaPartner.", "sito.partner."] as const;
export const CHIAVI_FIRST = [...CHIAVI_BLOCCHI, "sito.first."] as const;
export const CHIAVI_APP = [...CHIAVI_BLOCCHI, "paginaApp.", "sito.app."] as const;

/** Percorso di prenotazione (P5). */
export const CHIAVI_PRENOTA = [
  ...CHIAVI_RICERCA,
  "passi.",
  "barraPercorso.",
  "barraBasso.",
  "paginaAuto.",
  "paginaProtezione.",
  "paginaExtra.",
  "extraRiga.",
  "schedaAuto.",
  "riepilogoHTML.totale",
  "o_simile",
  "paginaDati.",
  "plurale.giorni.",
  "plurale.posti.",
  "plurale.valigie.",
  "sito.prenota.",
  "sito.errori.",
  "sito.prova.",
] as const;

/** Esito del pagamento e pagina della prenotazione (P5). */
export const CHIAVI_ESITO = [
  "paginaConferma.",
  "sito.esito.",
  "sito.gestisci.",
  "sito.errori.",
  "sito.prova.",
  "sito.prenota.",
  "riepilogoHTML.totale",
  "paginaContatti.chiama",
  "o_simile",
  "ritiro",
  "riconsegna",
] as const;
