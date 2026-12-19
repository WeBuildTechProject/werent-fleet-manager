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
  // (P7) banner dei cookie e voce «Accessibilità» del piè, su tutte le pagine nuove
  "sito.cookie.banner_titolo",
  "sito.cookie.banner_testo",
  "sito.cookie.personalizza",
  "sito.cookie.solo_necessari",
  "sito.cookie.accetta",
  "sito.cookie.salva",
  "sito.cookie.necessari",
  "sito.cookie.misurazione",
  "sito.cookie.marketing",
  "sito.cookie.preferenze",
  "sito.legale.accessibilita.titolo",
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
  "apriCal.",
  "disegnaCal.",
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

/** (notte del 15/12/2026) Blocchi ricchi delle vetrine: src/components/sito/vetrina.tsx. */
export const CHIAVI_VETRINA = [
  "o_simile",
  "altriProdottiHTML.",
  "r_app_",
  "bf_btn",
  "servizi_t",
  "s_flotta",
  "s_flotta_p",
  "s_business",
  "s_business_p",
  "serviziHTML.",
  "sito.home.first_riga",
  "sito.home.first_btn",
  "sito.servizi.",
  "sito.vetrina.",
  "aiuto_box_t",
  "aiuto_box_p",
  "aiuto_ph",
  "cerca",
  "domande_titolo",
  "domandeHomeHTML.",
  "serve_",
  "sito.furgoni.serve_",
  "q1",
  "q2",
  "q3",
  "q4",
  "q5",
  "q6",
  "q8",
  "qm7",
  "qm8",
  "schedaAuto.automatico",
  "schedaAuto.manuale",
  "plurale.posti.",
  "sito.recensioni.",
  "recensioniHTML.recensioni_precedenti",
  "recensioniHTML.recensioni_successive",
  // Risposte delle domande frequenti e domande veloci: gli articoli del centro aiuto.
  "sito.aiuto_art.cancellazione.",
  "sito.aiuto_art.pagamento.",
  "sito.aiuto_art.categoria.",
  "sito.aiuto_art.cauzione.",
  "sito.aiuto_art.eta.",
  "sito.aiuto_art.carte.",
  "sito.aiuto_art.documenti-ritiro.",
  "sito.aiuto_art.danni.titolo",
  "sito.aiuto_art.volo-ritardo.titolo",
] as const;

/** (P12) Modulo di richiesta (aziende, partner, mensile, lavoro, contatti): campi, esito, errori. */
export const CHIAVI_RICHIESTA = [
  "sito.richiesta.",
  "sito.errori.turnstile_failed",
  // (controllo di qualità del 16/12/2026, n. 14) testi sotto i campi sbagliati
  "sito.errori.campo_",
] as const;

/** Home completa (P4). */
export const CHIAVI_HOME = [
  ...CHIAVI_RICERCA,
  ...CHIAVI_BLOCCHI,
  ...CHIAVI_VETRINA,
  "aggiornaMeta.noleggio_auto",
  "h1_auto",
  "mottoTesti.noleggio_auto_di_qualita_a",
  "mottoHTML.il_prezzo_totale_prima_di",
  "altSfondo.immagine_illustrativa_suv_a_noleggio",
  "riquadriV4HTML.",
  "sito.home.",
] as const;

/** Furgoni (P4). */
export const CHIAVI_FURGONI = [
  ...CHIAVI_RICERCA,
  ...CHIAVI_BLOCCHI,
  ...CHIAVI_VETRINA,
  "sito.aziende.proposta_t",
  "sito.aiuto_art.furgoni-patente.",
  "h1_furgoni",
  "mottoTesti.noleggio_furgoni_di_qualita_a",
  "mottoHTML.il_prezzo_totale_prima_di",
  "altSfondo.immagine_illustrativa_furgone_a_noleggio",
  "furgoniSezioniHTML.",
  "riquadriV4HTML.",
  "sito.furgoni.",
] as const;

export const CHIAVI_MENSILE = [
  ...CHIAVI_BLOCCHI,
  ...CHIAVI_VETRINA,
  ...CHIAVI_RICHIESTA,
  "h1_mensile",
  "mottoTesti.noleggio_mensile_di_qualita_a",
  "mensileSezioniHTML.scegli_l_auto_o_il",
  "sito.mensile.",
  "sito.canoni.",
  "sito.aiuto_art.mensile-come.",
  "sito.aiuto_art.mensile-incluso.",
  "sito.aiuto_art.mensile-chiudere.",
] as const;
export const CHIAVI_SEDI = [
  ...CHIAVI_RICERCA,
  ...CHIAVI_BLOCCHI,
  ...CHIAVI_VETRINA,
  "mottoTesti.noleggio_auto_di_qualita_a",
  "mottoHTML.il_prezzo_totale_prima_di",
  "sedeContattoHTML.",
  "sito.sedi.",
] as const;
export const CHIAVI_CONTATTI = [...CHIAVI_BLOCCHI, ...CHIAVI_RICHIESTA, "paginaContatti.", "sito.contatti.", "sito.sedi."] as const;
export const CHIAVI_CHI_SIAMO = [...CHIAVI_BLOCCHI, "paginaChiSiamo.", "sito.chi_siamo.", "mottoHTML.il_prezzo_totale_prima_di", "schedaAuto.", "plurale.posti.", "sito.vetrina.categorie", "o_simile"] as const;
export const CHIAVI_LAVORA = [...CHIAVI_BLOCCHI, ...CHIAVI_RICHIESTA, "paginaLavora.", "sito.lavora."] as const;
export const CHIAVI_AZIENDE = [...CHIAVI_BLOCCHI, ...CHIAVI_RICHIESTA, "paginaAziende.", "h1_aziende", "sito.aziende.", "sito.partner.prezzo_t", "mottoHTML.il_prezzo_totale_prima_di", "q6", "sito.aiuto_art.fattura-elettronica.", "sito.aiuto_art.carte.", "sito.aiuto_art.eta.", "sito.aiuto_art.documenti-ritiro.", "sito.aiuto_art.altra-sede.", "sito.aiuto_art.cancellazione."] as const;
export const CHIAVI_PARTNER = [...CHIAVI_BLOCCHI, ...CHIAVI_RICHIESTA, "paginaPartner.", "sito.partner.", "pt_tipi.", "sito.aziende.sedi_t"] as const;
export const CHIAVI_FIRST = [...CHIAVI_BLOCCHI, "sito.first.", "sito.registrati.titolo"] as const;
export const CHIAVI_APP = [...CHIAVI_BLOCCHI, "paginaApp.", "sito.app.", "mockTelefonoHTML."] as const;

/** Percorso di prenotazione (P5). */
export const CHIAVI_PRENOTA = [
  ...CHIAVI_RICERCA,
  "sito.motivo.",
  "passi.",
  "barraPercorso.",
  "barraBasso.",
  "paginaAuto.",
  "unitaTesto.al_giorno",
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
  "dettaglioHTML.prenoti_la_categoria_ricevi_questo",
  "dettaglioHTML.continua",
  "dati.alimentazione.",
  "plurale.porte.",
  "sito.prenota.",
  "sito.riga.",
  "rendiPagina.serve_aiuto",
  "rendiPagina.parla_con_la_sede_al",
  "sito.errori.",
  "sito.prova.",
  // (controllo di qualità del 16/12/2026, n. 3-5) Regole di annullo, carta per la cauzione ed età, dal centro aiuto.
  "sito.aiuto_art.cancellazione.",
  "sito.aiuto_art.carte.3",
  "sito.aiuto_art.eta.",
] as const;

/** Esito del pagamento e pagina della prenotazione (P5). */
export const CHIAVI_ESITO = [
  "paginaConferma.",
  "sito.esito.",
  "sito.riga.",
  "plurale.giorni.",
  "sito.gestisci.",
  "sito.cambio.",
  "ora_ritiro",
  "ora_riconsegna",
  "sito.errori.",
  "sito.prova.",
  "sito.prenota.",
  "riepilogoHTML.totale",
  "paginaContatti.chiama",
  "o_simile",
  "ritiro",
  "riconsegna",
] as const;

/** Centro aiuto (P7): categorie, articoli e riquadri della demo; testi degli articoli solo dal sito (`sito.aiuto_art.*`). */
export const CHIAVI_AIUTO = [
  ...CHIAVI_BLOCCHI,
  "sito.aiuto_c.",
  "sito.aiuto_art.",
  "paginaAiuto.",
  "latoAiuto.",
  "risultatiAiutoHTML.",
  "paginaArticolo.domande_collegate",
  "sedeContattoHTML.chiama",
  "aggiornaMeta.centro_aiuto",
  "aggiornaMeta.centro_aiuto_2",
  "aggiornaMeta.centro_aiuto_werent_risposte_su",
  "aggiornaMeta.le_risposte_del_centro_aiuto",
  "briciole.percorso",
  "plurale.articoli.",
  "plurale.risposte.",
  "aiuto_ph",
  "m_centro",
  "m_sedi",
  "m_furgoni",
  "m_app",
  "m_first",
  "gruppiMenu.per_aziende",
  "sito.comune.richiedi_preventivo",
] as const;

/** Pagine legali (P7): testi della società e sintesi nelle altre lingue (`sito.legale.*`), privacy della demo. */
export const CHIAVI_LEGALI = [
  ...CHIAVI_BLOCCHI,
  "sito.legale.",
  "sito.cookie.",
  "cookie_colonne.",
  "privacy.01.",
  "privacy.02.",
  "privacy.03.",
  "privacy.04.",
  "privacy.05.",
  "privacy.06.",
  "paginaLegale.sede_legale",
  "paginaLegale.partita_iva",
  "paginaLegale.societa",
  "m_privacy",
  "m_cookie",
  "m_termini",
] as const;

/** Gestisci prenotazione senza account (P6). */
export const CHIAVI_GESTISCI = [
  ...CHIAVI_BLOCCHI,
  "sito.gestisci_cerca.",
  "paginaGestisci.",
  "paginaCheckin.nome_data_di_nascita_e",
  "paginaApp.cosa_puoi_fare",
  "altriProdottiHTML.patente",
  "altriProdottiHTML.dati_del_conducente",
  "serve_2_t",
  "gestisciHTML.cerca_un_altra_prenotazione",
  "sito.prenota.email",
  "sito.errori.",
  "sito.prenota.serve_aiuto",
  "m_centro",
] as const;

/** (gestionale 1.0.264) Modulo delle segnalazioni: solo nella sua scheda, le altre pagine dell'area restano leggere. */
export const CHIAVI_SEGNALAZIONI_IN_PIU = ["segnalazioniHTML.", "sito.segnala.", "sito.richiesta.controlla"] as const;

/** Area cliente, accesso, registrazione e check-in online (P8, P11): pagine private, testi solo del sito. */
export const CHIAVI_AREA = [
  ...CHIAVI_BLOCCHI,
  // Ricerca nella panoramica e riquadri dell'accesso (notte del 15/12/2026)
  ...CHIAVI_RICERCA,
  "altriModiHTML.",
  "segnalazioniHTML.prima_di_tutto",
  "segnalazioniHTML.se_ci_sono_feriti_chiama",
  "segnalazioniHTML.non_portare_il_mezzo_in",
  "segnalazioniHTML.danni_e_incidenti_le_regole",
  "sito.home.mensile_riga",
  "sito.home.aziende_riga",
  "sito.area.",
  "sito.accedi.",
  "sito.registrati.",
  "sito.checkin.",
  // (gestionale 1.0.259) documenti, passkey, profilo, sicurezza ed errori dell'area cliente e del check-in
  "sito.documenti.",
  "sito.passkey.",
  "sito.profilo.",
  "sito.sicurezza.",
  "sito.errori.",
  "sito.richiesta.facoltativo",
  "sito.richiesta.scegli",
  "sito.prenota.email",
  // (controllo di qualità del 16/12/2026, n. 8) bottone «Riprova» degli errori di lettura
  "sito.prenota.riprova",
  "sito.home.first_btn",
  "gestisci",
  "ritiro",
  "riconsegna",
  "riepilogoHTML.totale",
] as const;
