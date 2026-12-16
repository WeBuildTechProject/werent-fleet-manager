/**
 * Interruttore provvisorio: quando true, l'intero gestionale (staff) e
 * l'area clienti restano fuori uso e ogni tentativo di raggiungerli
 * reindirizza alla home pubblica. Pensato per la fase in cui il sito
 * pubblico viene pubblicato su www.werentsrl.com prima che il progetto
 * gestionale sia definitivamente approvato.
 *
 * Per riattivare il gestionale: impostare VITE_PUBLIC_SITE_ONLY=false
 * (o rimuovere la variabile) e ripubblicare. Nessun'altra modifica è
 * necessaria: tutte le route e i dati restano intatti.
 */
export const PUBLIC_SITE_ONLY = import.meta.env["VITE_PUBLIC_SITE_ONLY"] === "true";

/**
 * (decisione del responsabile del 16/12/2026) Pagine dello staff e area clienti del sito di prima: chiuse SEMPRE, anche
 * nella navigazione interna e senza variabili nella compilazione. Prima dipendeva da VITE_PUBLIC_SITE_ONLY, che se mancava
 * le lasciava aperte. Il gestionale vero e l'area nuova hanno i loro indirizzi; `src/server.ts` le chiude prima.
 */
export const PAGINE_DI_PRIMA_CHIUSE = true as boolean;

/**
 * Motore di prenotazione del sito:
 *  - "werent": prenotazione nativa collegata al gestionale We Rent (lotto 7b);
 *  - altrimenti, in fase provvisoria, l'iframe RentHub.
 * Si attiva con VITE_BOOKING_ENGINE=werent quando il gestionale è raggiungibile online.
 */
export const BOOKING_ENGINE: "werent" | "renthub" | "legacy" =
  import.meta.env["VITE_BOOKING_ENGINE"] === "werent"
    ? "werent"
    : PUBLIC_SITE_ONLY
      ? "renthub"
      : "legacy";
