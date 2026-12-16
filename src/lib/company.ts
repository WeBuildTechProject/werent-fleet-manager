/** Dati aziendali ufficiali We Rent S.r.l. — unica fonte di verità. */
export const company = {
  name: "We Rent S.r.l.",
  group: "We Build Tech S.r.l.",
  vat: "04131090922",
  rea: "CA 365591",
  ateco: "77.11",
  shareCapital: "20.000 €",
  // Sede legale confermata dal responsabile il 15/12/2026.
  legalAddress: "Via Stamira 10, 09134 Cagliari (CA)",
  phone: "+39 389 286 5597",
  phoneHref: "tel:+393892865597",
  whatsapp: "https://wa.me/393892865597",
  email: "booking@werentsrl.com",
  site: "www.werentsrl.com",
} as const;

export type Branch = {
  id: string;
  code: string;
  city: string;
  /** Nome breve per gli elenchi dei recapiti («Cagliari e Olbia: …»). */
  breve: string;
  name: string;
  address: string;
  /**
   * (controllo di qualità del 16/12/2026, n. 30) Comune dell'indirizzo, per i dati strutturati di Google: «city» è
   * un'etichetta («Olbia Aeroporto»), non un comune. Il valore è quello già scritto in `address`.
   */
  comune: string;
  area: { it: string; en: string };
  /** Telefono e WhatsApp della sede (Linate ha un numero proprio). */
  phone: string;
  phoneHref: string;
  whatsappNumber: string;
  mapQuery: string;
};

// Recapiti confermati dal responsabile il 15/12/2026: Cagliari e Olbia +39 389 286 5597, Milano Linate +39 392 899 3220,
// telefono e WhatsApp. Sono il ripiego: se il gestionale manda il telefono o il `whatsapp` della sede in /config, vale
// quello (src/components/sito/sedi.tsx). Email per le candidature e referente per aziende e partner: da completare
// (finché mancano, i moduli mandano le richieste al gestionale, src/lib/sito/richieste.ts).
// (revisione del 14/12/2026, secondo giro) Tolti gli orari presi dalla scheda Google («07:00 – 01:30 · assistenza
// 24/7»): non li usava nessuna pagina e gli orari veri delle sedi arrivano dal gestionale (`openingHours` di /config).
const GENERAL_PHONE = {
  phone: "+39 389 286 5597",
  phoneHref: "tel:+393892865597",
  whatsappNumber: "393892865597",
};

export const branches: Branch[] = [
  {
    id: "cagliari",
    code: "CAG",
    city: "Cagliari — Elmas",
    breve: "Cagliari",
    name: "Cagliari Aeroporto (Elmas)",
    address: "Via Bacco 11, Z.I. Aeroporto, Elmas (CA)",
    comune: "Elmas",
    area: { it: "Sede principale · Sud Sardegna", en: "Main branch · South Sardinia" },
    ...GENERAL_PHONE,
    mapQuery: "Via Bacco 11 Elmas Cagliari",
  },
  {
    id: "olbia",
    code: "OLB",
    city: "Olbia Aeroporto",
    breve: "Olbia",
    name: "Olbia Costa Smeralda",
    address: "Via Ruanda 11, Olbia (SS)",
    comune: "Olbia",
    area: { it: "Nord Sardegna", en: "North Sardinia" },
    ...GENERAL_PHONE,
    mapQuery: "Via Ruanda 11 Olbia",
  },
  {
    id: "linate",
    code: "LIN",
    city: "Milano Linate",
    breve: "Milano Linate",
    name: "Milano Linate Aeroporto",
    address: "Aeroporto di Milano Linate, Segrate (MI)",
    comune: "Segrate",
    area: { it: "Nord Italia", en: "Northern Italy" },
    phone: "+39 392 899 3220",
    phoneHref: "tel:+393928993220",
    whatsappNumber: "393928993220",
    mapQuery: "Aeroporto di Milano Linate",
  },
];
