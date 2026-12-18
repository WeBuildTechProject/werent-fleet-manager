import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { HOST_ANTEPRIMA, ambienteSito } from "@/lib/ambiente";
import { PAGINA_DI_ARRIVO, PROVENIENZA_SEMPRE, TAG_SEMPRE } from "@/lib/sito/consenso-google";
import { CONVERSIONE } from "@/lib/sito/conversione-ads";
import { percorsoPrivato } from "@/lib/percorsi-privati";

/**
 * GA4 + Google Ads, SOLO con il consenso (decisione del responsabile del 16/12/2026: «nel dubbio, niente senza consenso»).
 * Consent Mode v2 in forma base: prima della scelta, o se si rifiuta, il tag non si carica e a Google non arriva nessuna
 * richiesta. Statistiche e pubblicità seguono ciascuna la propria scelta: con le sole statistiche Google Ads non si
 * configura, con la sola pubblicità non si configura Analytics. Lo stesso vale per la provenienza dagli annunci.
 * Configurazione nella build (.env):
 *   VITE_GA4_ID=G-XXXXXXX                      proprietà GA4 (eventi e «purchase»)
 *   VITE_GOOGLE_ADS_ID=AW-XXXXXXX              account Google Ads (visite e provenienza dagli annunci)
 * La conversione «prenotazione» di Google Ads NON si configura qui: ID ed etichetta stanno solo in
 * src/lib/sito/conversione-ads.ts (16/12/2026). VITE_GOOGLE_ADS_PURCHASE_LABEL non si legge più.
 * Se le variabili non arrivano alla build, valgono gli ID di We Rent scritti qui sotto (comunicati il 06/11/2026):
 * sono ID pubblici, compaiono comunque nel codice della pagina.
 */
const DEFAULT_GA4_ID = "G-THX7GBFP8E";
const DEFAULT_GOOGLE_ADS_ID = "AW-11360633325";
const envOr = (v: unknown, fallback: string) =>
  typeof v === "string" && v.trim() ? v.trim() : fallback;
export const GA4_ID = envOr(import.meta.env["VITE_GA4_ID"], DEFAULT_GA4_ID);
export const GOOGLE_ADS_ID = envOr(import.meta.env["VITE_GOOGLE_ADS_ID"], DEFAULT_GOOGLE_ADS_ID);

const CONSENT_KEY = "werent.consent";
/**
 * Nella testa della pagina, prima che si veda qualcosa: chi ha già scelto sui cookie non vede comparire il banner che ora
 * arriva già scritto dal server (src/components/sito/banner-cookie.tsx). Legge la stessa memoria di `readConsent`.
 */
export const SCRIPT_CONSENSO =
  `try{if(JSON.parse(localStorage.getItem("${CONSENT_KEY}")))document.documentElement.dataset.consenso="dato"}catch(e){}` +
  // (revisione del 15/12/2026) Un pulsante premuto prima che il codice sia pronto si annota e basta, uguale per tutti: il
  // banner sparisce e la scelta si applica all'avvio (`ConsentProvider`). Fino ad allora nessun tag e nessuna memoria.
  `document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest(".banner-cookie--prima [data-scelta]");if(b){window.__consenso=b.dataset.scelta;if(window.__consenso!=="altro")document.documentElement.dataset.consenso="dato"}},true);`;

export const SOLO_NECESSARI: Consent = { necessary: true, analytics: false, marketing: false };
export const ACCETTA_TUTTO: Consent = { necessary: true, analytics: true, marketing: true };

/** Pulsante premuto prima dell'avvio: si legge una volta sola. «altro» è «Personalizza». */
export function sceltaAnticipata(): "necessari" | "tutti" | "altro" | null {
  const w = window as unknown as { __consenso?: string };
  const s = w.__consenso;
  delete w.__consenso;
  return s === "necessari" || s === "tutti" || s === "altro" ? s : null;
}
const UTM_KEY = "werent.utm";

export type Consent = { necessary: true; analytics: boolean; marketing: boolean };

type Gtag = (...args: unknown[]) => void;

/**
 * gtag ufficiale di Google: nel dataLayer va spinto l'oggetto `arguments`, NON un array
 * (gtag.js ignora gli array: config ed event non partirebbero). Per questo è una function
 * classica e non una arrow function, che non ha `arguments`.
 */
function ensureGtag(): Gtag {
  const w = window as unknown as { dataLayer?: unknown[]; gtag?: Gtag };
  w.dataLayer = w.dataLayer || [];
  if (!w.gtag) {
    w.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    } as Gtag;
  }
  return w.gtag;
}

function gtag(...args: unknown[]) {
  ensureGtag()(...args);
}

export function readConsent(): Consent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Consent>;
    return { necessary: true, analytics: !!parsed.analytics, marketing: !!parsed.marketing };
  } catch {
    return null;
  }
}

/** Scelta di questa pagina: vale se la memoria del browser non è disponibile. */
let sceltaInPagina: Consent | null = null;

/** Scelta in vigore adesso. La memoria viene prima: una revoca fatta in un'altra scheda vale subito anche qui. */
const consensoAttuale = (): Consent => readConsent() ?? sceltaInPagina ?? SOLO_NECESSARI;

function statoConsenso(c: Consent) {
  const si = (x: boolean) => (x ? "granted" : "denied");
  return { ad_storage: si(c.marketing), ad_user_data: si(c.marketing), ad_personalization: si(c.marketing), analytics_storage: si(c.analytics) };
}

/** Vale la voce? Con il tag sempre caricato (A3, src/lib/sito/consenso-google.ts) decide Google dallo stato del consenso. */
const statistiche = (c: Consent) => TAG_SEMPRE || c.analytics;
const pubblicita = (c: Consent) => TAG_SEMPRE || c.marketing;

/** Account Google ammessi dalla scelta. */
const accountAmmessi = (c: Consent): string[] => [
  ...new Set([
    ...(statistiche(c) && GA4_ID ? [GA4_ID] : []),
    ...(pubblicita(c) && GOOGLE_ADS_ID ? [GOOGLE_ADS_ID] : []),
    // Conversione accesa su un altro account Ads: anche quello va configurato, sempre e solo con il consenso alla pubblicità.
    ...(pubblicita(c) && CONVERSIONE ? [CONVERSIONE.account] : []),
  ]),
];

/** Account già configurati in questa pagina; vuoto = tag non caricato. */
const configurati = new Set<string>();

const inLocale = () =>
  typeof window !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
/** In locale gli eventi ammessi dal consenso finiscono qui al posto di Google: li legge la prova nel browser (scripts/prova-percorso.mjs). */
function registraInLocale(nome: string, params: Record<string, unknown>): boolean {
  if (!inLocale()) return false;
  const w = window as unknown as { __eventiProva?: { nome: string; params: Record<string, unknown> }[] };
  (w.__eventiProva ??= []).push({ nome, params });
  return true;
}

/**
 * Pagine il cui indirizzo può contenere codici personali (?t=, ?h=, ?accesso=): alla misurazione va senza parametri.
 * (revisione del 15/12/2026) Anche il numero di prenotazione di Gestisci (?numero=) e le parole scritte nella ricerca del
 * centro aiuto (?q=): sono testo del visitatore. Gli articoli (/aiuto/…) non hanno parametri e restano com'erano.
 */
export const PAGINE_CON_CODICI = /^(\/(en|de|es|fr|pt|ru|ar|zh))?\/((prenotazione|area-riservata|checkin|gestisci)(\/|$)|aiuto\/?$)/;

/** Anteprima del sito nuovo (valore scritto dal server nella pagina, o indirizzo dell'anteprima): tag spento. */
export function tagSpentoNellAnteprima(): boolean {
  if (ambienteSito().anteprima) return true;
  return typeof window !== "undefined" && window.location?.hostname === HOST_ANTEPRIMA;
}

const CODICI_ANNUNCIO = ["gclid", "gbraid", "wbraid"];

/**
 * Indirizzo da dare alla misurazione, oppure null se va bene com'è.
 * (revisione del 27/11) Sulle pagine della prenotazione contiene i codici personali del link (?t=…, ?h=…): si toglie tutto.
 * Chi ha accesso alle statistiche non deve poter aprire le prenotazioni. (P14) Anche con il prefisso di lingua.
 * (16/12/2026) Con le sole statistiche si tolgono i codici degli annunci: sono di Google Ads, che non è stato accettato.
 */
function indirizzoDaMisurare(u: URL, c: Consent): string | null {
  if (PAGINE_CON_CODICI.test(u.pathname)) return u.origin + u.pathname;
  if (c.marketing || !CODICI_ANNUNCIO.some((k) => u.searchParams.has(k))) return null;
  for (const k of CODICI_ANNUNCIO) u.searchParams.delete(k);
  return u.href;
}

/**
 * Carica il tag Google per gli account accettati; senza consenso non fa NIENTE. Si può richiamare: se il cliente accetta
 * anche l'altra voce si aggiunge solo quell'account. Esportata per le prove.
 */
export function loadGoogleTag(consent: Consent) {
  if (typeof document === "undefined") return;
  const nuovi = accountAmmessi(consent).filter((id) => !configurati.has(id));
  if (!nuovi.length) {
    // (A3) Tag già caricato con tutti gli account: la scelta nuova arriva a Google come aggiornamento del consenso.
    if (TAG_SEMPRE && configurati.size) {
      gtag("consent", "update", statoConsenso(consent));
      gtag("set", "ads_data_redaction", !consent.marketing);
    }
    return;
  }
  // Prove sul computer (sito in locale, gestionale finto): niente tag Google, così le prove non mandano
  // visite, inizi di prenotazione o acquisti finti all'account vero (P5, 14/12/2026).
  if (inLocale()) return;
  // (revisione del 14/12/2026, punto basso) Nell'anteprima niente tag Google: le visite dello staff non vanno nelle
  // statistiche né in Google Ads, e Google non deve vedere gli indirizzi dell'anteprima.
  if (tagSpentoNellAnteprima()) return;
  const primo = configurati.size === 0;
  if (primo) {
    gtag("js", new Date());
    gtag("consent", "default", TAG_SEMPRE ? { ...statoConsenso(consent), wait_for_update: 500 } : statoConsenso(consent));
  } else gtag("consent", "update", statoConsenso(consent));
  gtag("set", "ads_data_redaction", !consent.marketing);
  const cfg: Record<string, string> = {};
  try {
    const qui = indirizzoDaMisurare(new URL(window.location.href), consent);
    if (qui) cfg["page_location"] = qui;
    const ref = new URL(document.referrer);
    const prima = ref.origin === window.location.origin ? indirizzoDaMisurare(ref, consent) : null;
    if (prima) cfg["page_referrer"] = prima;
  } catch {
    // nessuna provenienza
  }
  for (const id of nuovi) {
    configurati.add(id);
    gtag("config", id, ...(Object.keys(cfg).length ? [cfg] : []));
  }
  if (!primo) return;
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${nuovi[0]}`;
  document.head.appendChild(script);
}

/** Cookie di Google della voce non accettata: si tolgono dal dominio della pagina e da quelli sopra, dove li scrive il tag. */
function togliCookieGoogle(c: Consent) {
  const nomi = document.cookie
    .split(";")
    .map((x) => x.split("=")[0]!.trim())
    .filter((n) => (!c.analytics && /^_(ga|gid|gat)(_|$)/.test(n)) || (!c.marketing && /^_(gcl|gac)_/.test(n)));
  const pezzi = window.location.hostname.split(".");
  const domini = ["", ...pezzi.slice(0, -1).map((_, i) => `; domain=.${pezzi.slice(i).join(".")}`)];
  for (const n of nomi) for (const d of domini) document.cookie = `${n}=; path=/; max-age=0${d}`;
}

/**
 * Mette in pratica una scelta: cancella ciò che non è accettato (anche alla prima visita dopo un rifiuto) e poi carica ciò
 * che lo è. Uno script già partito non si può scaricare e continuerebbe a mandare segnali senza cookie: se si revoca una
 * voce già attiva la pagina si ricarica, e riparte senza. Esportata per le prove.
 */
export function applicaScelta(c: Consent) {
  sceltaInPagina = c;
  const ammessi = accountAmmessi(c);
  const revocata = [...configurati].some((id) => !ammessi.includes(id));
  if (c.marketing || PROVENIENZA_SEMPRE) captureUtm();
  else dimenticaProvenienza();
  if (!c.analytics && !c.marketing) togliMemoria(FIRED_KEY);
  if (revocata && GA4_ID && !c.analytics) (window as unknown as Record<string, unknown>)[`ga-disable-${GA4_ID}`] = true;
  togliCookieGoogle(c);
  if (revocata) window.location.reload();
  else loadGoogleTag(c);
}

function togliMemoria(chiave: string) {
  try {
    window.sessionStorage.removeItem(chiave);
    window.localStorage.removeItem(chiave);
  } catch {
    /* memoria non disponibile: non c'è niente da togliere */
  }
}

type ConsentContext = {
  consent: Consent | null;
  save: (consent: Consent) => void;
  reopen: () => void;
  bannerOpen: boolean;
  /** Falso nel server e fino a quando il browser non ha letto la scelta già fatta. */
  letto: boolean;
  /** «Personalizza» premuto prima dell'avvio: il banner si apre già con le scelte. */
  conScelte: boolean;
};

const Ctx = createContext<ConsentContext>({
  consent: null,
  save: () => {},
  reopen: () => {},
  bannerOpen: false,
  letto: false,
  conScelte: false,
});

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<Consent | null>(null);
  const [bannerOpen, setBannerOpen] = useState(false);
  const [letto, setLetto] = useState(false);
  const [conScelte, setConScelte] = useState(false);

  useEffect(() => {
    // Prima la provenienza, solo in questa pagina: si salva se il cliente accetta la pubblicità.
    captureUtm();
    const stored = readConsent();
    const anticipata = sceltaAnticipata();
    if (stored) {
      setConsent(stored);
      applicaScelta(stored);
    } else if (anticipata === "necessari" || anticipata === "tutti") {
      save(anticipata === "tutti" ? ACCETTA_TUTTO : SOLO_NECESSARI);
    } else {
      setConScelte(anticipata === "altro");
      setBannerOpen(true);
      // (A3) Prima della scelta: tag caricato con tutto negato, se l'interruttore è acceso.
      if (TAG_SEMPRE) loadGoogleTag(SOLO_NECESSARI);
    }
    setLetto(true);
    return listenForContactsAndRentHub();
  }, []);

  const save = useCallback((next: Consent) => {
    setConsent(next);
    setBannerOpen(false);
    try {
      window.localStorage.setItem(CONSENT_KEY, JSON.stringify(next));
    } catch {
      /* storage non disponibile: il consenso resta valido per la sessione */
    }
    applicaScelta(next);
  }, []);

  const reopen = useCallback(() => setBannerOpen(true), []);

  return <Ctx.Provider value={{ consent, save, reopen, bannerOpen, letto, conScelte }}>{children}</Ctx.Provider>;
}

export function useConsent() {
  return useContext(Ctx);
}

/* ---------------------------------- UTM ---------------------------------- */

const ATTRIBUTION_KEY = "werent.attribution";

/**
 * Provenienza dell'annuncio nella pagina aperta, e basta: nella memoria della scheda e al gestionale va SOLO con il consenso
 * alla pubblicità (decisione del responsabile del 16/12/2026). Chi cambia pagina senza scegliere la perde: è voluto.
 */
let provenienzaInPagina: Record<string, string> = {};

/**
 * (18/12/2026, richiesta di chi segue gli annunci) Pagina di arrivo: la prima pagina pubblica vista, con i soli parametri
 * utm_*. Stessa regola della provenienza: nella memoria della scheda e al gestionale solo con il consenso alla pubblicità.
 * Mai una pagina privata (prenotazione, area clienti): nell'indirizzo ci sono codici della persona.
 */
const ARRIVO_KEY = "werent.arrivo";
let arrivoInPagina = "";

function paginaDiArrivo(): string {
  const { pathname, search } = window.location;
  if (!PAGINA_DI_ARRIVO || percorsoPrivato(pathname)) return "";
  const soloUtm = new URLSearchParams();
  new URLSearchParams(search).forEach((v, k) => {
    if (v && k.startsWith("utm_")) soloUtm.append(k, v);
  });
  const q = soloUtm.toString();
  return `${pathname}${q ? `?${q}` : ""}`.slice(0, 500);
}

function pickAttribution(search: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  search.forEach((v, k) => {
    if (v && (CODICI_ANNUNCIO.includes(k) || k.startsWith("utm_"))) out[k] = v.slice(0, 500);
  });
  return out;
}

/**
 * Parametri di provenienza dell'annuncio da inoltrare al motore RentHub: gclid, gbraid, wbraid e utm_*.
 * Quelli nell'URL della pagina; se mancano (atterraggio su una landing, poi /prenota), quelli salvati
 * all'atterraggio nella stessa sessione. Senza consenso alla pubblicità: niente.
 */
export function attributionParams(): Record<string, string> {
  if (typeof window === "undefined" || !(PROVENIENZA_SEMPRE || consensoAttuale().marketing)) return {};
  const fromUrl = pickAttribution(new URLSearchParams(window.location.search));
  if (Object.keys(fromUrl).length) return fromUrl;
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : provenienzaInPagina;
  } catch {
    return provenienzaInPagina;
  }
}

export type Utm = {
  utm_source?: string | undefined;
  utm_medium?: string | undefined;
  utm_campaign?: string | undefined;
};

/** Rifiuto o revoca della pubblicità: via dalla pagina e dalla memoria della scheda. */
function dimenticaProvenienza() {
  provenienzaInPagina = {};
  arrivoInPagina = "";
  togliMemoria(ARRIVO_KEY);
  togliMemoria(ATTRIBUTION_KEY);
  togliMemoria(UTM_KEY);
}

/** Legge la provenienza dall'indirizzo; la salva nella scheda, per le pagine dopo, solo con il consenso alla pubblicità. */
export function captureUtm() {
  if (typeof window === "undefined") return;
  const trovata = pickAttribution(new URLSearchParams(window.location.search));
  if (Object.keys(trovata).length) provenienzaInPagina = trovata;
  if (!arrivoInPagina) arrivoInPagina = paginaDiArrivo();
  if (!PROVENIENZA_SEMPRE && !consensoAttuale().marketing) return;
  try {
    if (arrivoInPagina && !window.sessionStorage.getItem(ARRIVO_KEY)) window.sessionStorage.setItem(ARRIVO_KEY, arrivoInPagina);
  } catch {
    /* ignora */
  }
  const attribution = provenienzaInPagina;
  if (Object.keys(attribution).length) {
    try {
      window.sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(attribution));
    } catch {
      /* ignora */
    }
  }
  const found: Utm = {
    utm_source: attribution["utm_source"],
    utm_medium: attribution["utm_medium"],
    utm_campaign: attribution["utm_campaign"],
  };
  if (!found.utm_source && !found.utm_medium && !found.utm_campaign) return;
  try {
    window.sessionStorage.setItem(UTM_KEY, JSON.stringify(found));
  } catch {
    /* ignora */
  }
}

/**
 * (P5, 14/12/2026) Provenienza della pubblicità da mandare con la prenotazione (`POST /bookings`: gclid e UTM,
 * API-SITO §3bis; gbraid e wbraid li salva la 1.0.272, prima il gestionale li ignora). Solo con il consenso. Si legge quella salvata all'arrivo nella sessione (captureUtm), mai dati personali; al massimo
 * 200 caratteri per campo, come accetta il gestionale.
 */
function arrivoSalvato(): string | undefined {
  if (!PAGINA_DI_ARRIVO || typeof window === "undefined" || !(PROVENIENZA_SEMPRE || consensoAttuale().marketing)) return undefined;
  let x = arrivoInPagina;
  try {
    x = window.sessionStorage.getItem(ARRIVO_KEY) ?? arrivoInPagina;
  } catch {
    /* memoria non disponibile: vale quella della pagina */
  }
  return x.startsWith("/") && !x.startsWith("//") ? x.slice(0, 500) : undefined;
}

export function attribuzionePrenotazione(): {
  gclid?: string;
  gbraid?: string;
  wbraid?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  landingPage?: string;
} {
  const a = attributionParams();
  const v = (k: string) => {
    const x = a[k]?.trim();
    return x ? x.slice(0, 200) : undefined;
  };
  const out = {
    gclid: v("gclid"),
    gbraid: v("gbraid"),
    wbraid: v("wbraid"),
    utmSource: v("utm_source"),
    utmMedium: v("utm_medium"),
    utmCampaign: v("utm_campaign"),
    // (gestionale 1.0.284; prima li ignora) Parola chiave, annuncio e pagina di arrivo.
    utmTerm: v("utm_term"),
    utmContent: v("utm_content"),
    landingPage: arrivoSalvato(),
  };
  return Object.fromEntries(Object.entries(out).filter(([, x]) => x)) as ReturnType<typeof attribuzionePrenotazione>;
}

export function storedUtm(): Utm {
  if (typeof window === "undefined" || !(PROVENIENZA_SEMPRE || consensoAttuale().marketing)) return {};
  try {
    const raw = window.sessionStorage.getItem(UTM_KEY);
    return raw ? (JSON.parse(raw) as Utm) : {};
  } catch {
    return {};
  }
}

/* --------------------------------- Eventi ---------------------------------- */

/** Evento per i soli account accettati (`send_to`): senza consenso non parte niente. */
export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  const ammessi = accountAmmessi(consensoAttuale());
  if (!ammessi.length || registraInLocale(name, params)) return;
  const verso = ammessi.filter((id) => configurati.has(id));
  if (verso.length) gtag("event", name, { ...params, send_to: verso });
}

/**
 * Clic su telefono e WhatsApp in qualunque punto del sito (eventi «click_phone» e «click_whatsapp»,
 * con la sede se il link la indica: data-branch="LIN"). Messaggi dal motore RentHub nell'iframe:
 * registrati nel dataLayer («renthub_message») per capire, nel test, se RentHub segnala la prenotazione conclusa.
 */
/**
 * (18/12/2026, richiesta A5 di Alessio Biddiri) Sede di un clic su telefono o WhatsApp, per gli eventi: quella scritta sul
 * collegamento, poi quella della pagina (`/sedi/lin`), poi quella scelta nella ricerca (`?da=LIN`), infine quella del
 * numero: Linate ha il suo, Cagliari e Olbia hanno lo stesso (si conta su Cagliari). Esportata per le prove.
 */
export function sedeDelContatto(indicata: string | null, percorso: string, ricerca: string, numero: string): string {
  // Solo le sedi degli annunci: un codice qualunque scritto nell'indirizzo non arriva alle statistiche.
  const valida = (s: string | null | undefined) => (s && /^(CAG|LIN|OLB)$/i.test(s) ? s.toUpperCase() : null);
  const scritta = valida(indicata);
  if (scritta) return scritta;
  // Il numero di Linate è solo di Linate, anche cliccato dal piede di un'altra pagina; quello della Sardegna vale per
  // Cagliari e Olbia, e lì decide la pagina o la sede scelta.
  if (numero.replace(/\D/g, "").endsWith("3928993220")) return "LIN";
  const dellaPagina = valida(/\/sedi\/([a-z]{3})(\/|$)/i.exec(percorso)?.[1]) ?? valida(new URLSearchParams(ricerca).get("da"));
  if (!numero.replace(/\D/g, "")) return dellaPagina ?? "CAG";
  return dellaPagina && dellaPagina !== "LIN" ? dellaPagina : "CAG";
}

/**
 * (18/12/2026, richiesta A6 di Alessio Biddiri) Il sito cambia pagina senza ricaricare: a ogni cambio una «page_view» a
 * GA4 con indirizzo e titolo nuovi. Quella del primo caricamento la manda già il tag (`config`): qui non si ripete.
 * L'indirizzo passa da `indirizzoDaMisurare`: mai codici personali, mai codici degli annunci senza il consenso.
 */
export function vistaPagina(prima: string | null) {
  if (typeof window === "undefined") return;
  const c = consensoAttuale();
  if (!statistiche(c) || !GA4_ID) return;
  const pulisci = (indirizzo: string) => {
    try {
      const u = new URL(indirizzo, window.location.origin);
      return indirizzoDaMisurare(u, c) ?? u.href;
    } catch {
      return window.location.origin;
    }
  };
  const params = {
    page_location: pulisci(window.location.href),
    page_title: document.title,
    ...(prima ? { page_referrer: pulisci(prima) } : {}),
    send_to: GA4_ID,
  };
  if (registraInLocale("page_view", params)) return;
  if (configurati.has(GA4_ID)) gtag("event", "page_view", params);
}

function listenForContactsAndRentHub() {
  if (typeof document === "undefined") return undefined;
  const onClick = (e: MouseEvent) => {
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a) return;
    const href = a.getAttribute("href") ?? "";
    const telefono = href.startsWith("tel:") ? href.slice(4) : null;
    const whatsapp = /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href) ? (/wa\.me\/(\d+)/.exec(href)?.[1] ?? "") : null;
    if (telefono === null && whatsapp === null) return;
    // Numeri di emergenza (112): non sono contatti di We Rent.
    if (telefono !== null && telefono.replace(/\D/g, "").length < 6) return;
    const indicata = a.dataset["branch"] ?? a.closest("[data-branch]")?.getAttribute("data-branch") ?? null;
    const sede = sedeDelContatto(indicata, window.location.pathname, window.location.search, telefono ?? whatsapp ?? "");
    // (18/12/2026, A5) Pagine aziende e partner: lì si scrive solo ad assistenza@, nessun evento di telefonata.
    if (telefono !== null && /^(\/[a-z]{2})?\/(aziende|partner)(\/|$)/.test(window.location.pathname)) return;
    const base = { sede, branch: indicata ?? sede, page_path: window.location.pathname };
    if (telefono !== null) trackEvent("click_phone", { ...base, phone_number: telefono });
    else trackEvent("click_whatsapp", { ...base, whatsapp_number: whatsapp });
  };
  const onMessage = (e: MessageEvent) => {
    let host = "";
    try {
      host = new URL(e.origin).hostname;
    } catch {
      return;
    }
    if (!host.endsWith("renthubsoftware.com")) return;
    const data =
      typeof e.data === "string"
        ? e.data
        : (() => {
            try {
              return JSON.stringify(e.data);
            } catch {
              return String(e.data);
            }
          })();
    // Prenotazione conclusa nel motore RentHub:
    // { type: "werent_booking_completed", reservationCode, value, currency } (oggetto o stringa JSON).
    const booking = parseBookingCompleted(e.data);
    if (booking) trackBookingConversion(booking);
    const w = window as unknown as { dataLayer?: unknown[]; __renthubMessages?: string[] };
    w.__renthubMessages = [...(w.__renthubMessages ?? []), data.slice(0, 500)].slice(-50);
    if (!configurati.size) return;
    w.dataLayer = w.dataLayer ?? [];
    w.dataLayer.push({ event: "renthub_message", renthub_data: data.slice(0, 500) });
  };
  document.addEventListener("click", onClick, true);
  window.addEventListener("message", onMessage);
  return () => {
    document.removeEventListener("click", onClick, true);
    window.removeEventListener("message", onMessage);
  };
}

/** Messaggio «werent_booking_completed» → codice, valore e valuta della prenotazione; null se non lo è. */
export function parseBookingCompleted(
  raw: unknown,
): { reservationCode: string; value: number; currency: string } | null {
  let d: unknown = raw;
  if (typeof d === "string") {
    try {
      d = JSON.parse(d);
    } catch {
      return null;
    }
  }
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  if (o["type"] !== "werent_booking_completed") return null;
  const reservationCode = String(o["reservationCode"] ?? "")
    .trim()
    .slice(0, 100);
  const value =
    typeof o["value"] === "number"
      ? o["value"]
      : Number(String(o["value"] ?? "").replace(",", "."));
  if (!reservationCode || !Number.isFinite(value)) return null;
  const c = o["currency"];
  const currency = typeof c === "string" && /^[A-Za-z]{3}$/.test(c) ? c.toUpperCase() : "EUR";
  return { reservationCode, value, currency };
}

/** Inizio prenotazione: apertura del motore (RentHub o nativo), con la sede se scelta. */
export function trackBeginCheckout(engine: "renthub" | "werent", branch?: string | null) {
  trackEvent("begin_checkout", {
    booking_engine: engine,
    branch: branch ?? "non_indicata",
    currency: "EUR",
  });
}

/** (P5) Scelta dell'auto nel percorso nativo (COLLEGAMENTI della demo: «add_to_cart alla scelta dell'auto»). */
export function trackAddToCart(categoria: string, totaleCents: number | null) {
  trackEvent("add_to_cart", {
    currency: "EUR",
    ...(totaleCents != null ? { value: totaleCents / 100 } : {}),
    items: [{ item_id: categoria, item_name: categoria, item_category: "noleggio" }],
  });
}

/* ------------------------------- Conversioni ------------------------------ */

const firedConversions = new Set<string>();

const FIRED_KEY = "werent.conversions";

/**
 * Deduplica per codice prenotazione. (18/12/2026, A2) Nella memoria del browser e non più solo in quella della scheda: chi
 * riapre la pagina di conferma un altro giorno (dal link dell'email) non fa contare la prenotazione due volte. Dentro ci
 * sono solo nome dell'evento e codice della prenotazione.
 */
function alreadyFired(code: string): boolean {
  if (firedConversions.has(code)) return true;
  firedConversions.add(code);
  const leggi = (m: Storage) => {
    try {
      return JSON.parse(m.getItem(FIRED_KEY) ?? "[]") as string[];
    } catch {
      return [];
    }
  };
  try {
    const list = [...new Set([...leggi(window.localStorage), ...leggi(window.sessionStorage)])];
    if (list.includes(code)) return true;
    window.localStorage.setItem(FIRED_KEY, JSON.stringify([...list, code].slice(-50)));
  } catch {
    /* storage non disponibile: resta la deduplica in memoria */
  }
  return false;
}

/* Dettagli dell'acquisto per l'evento (A2): sede, tipo, pagamento e mezzo. Nessun dato della persona. */
export type DettagliAcquisto = { sede: string; tipo: "auto" | "furgone" | "mensile"; pagamento: "ora" | "al ritiro"; categoria: string; modello: string };
const ACQUISTI_KEY = "werent.acquisti";

/** Alla creazione della prenotazione, prima di andare a pagare: la pagina di esito li ritrova con il codice del blocco. */
export function ricordaAcquisto(holdId: string, d: DettagliAcquisto) {
  try {
    const tutti = JSON.parse(window.sessionStorage.getItem(ACQUISTI_KEY) ?? "{}") as Record<string, DettagliAcquisto>;
    const tenuti = Object.fromEntries(Object.entries(tutti).slice(-9));
    window.sessionStorage.setItem(ACQUISTI_KEY, JSON.stringify({ ...tenuti, [holdId]: d }));
  } catch {
    /* memoria non disponibile: l'evento parte senza i dettagli */
  }
}

export type RiepilogoBlocco = { pickupBranch?: string | null; categoryCode?: string | null; isCommercial?: boolean; payNowFull?: boolean };

/**
 * Dettagli dell'acquisto: quelli ricordati nella scheda; se mancano (pagamento finito in un'altra scheda o su un altro
 * dispositivo) quelli che il gestionale dà con l'esito del blocco (`summary`, dalla 1.0.284), senza il nome del modello.
 */
export function dettagliAcquisto(holdId: string, riepilogo?: RiepilogoBlocco | null): DettagliAcquisto | null {
  try {
    const d = (JSON.parse(window.sessionStorage.getItem(ACQUISTI_KEY) ?? "{}") as Record<string, DettagliAcquisto>)[holdId];
    if (d && typeof d.sede === "string" && typeof d.categoria === "string") return d;
  } catch {
    /* memoria non disponibile: si prova con il riepilogo del gestionale */
  }
  if (!riepilogo?.pickupBranch || !riepilogo.categoryCode) return null;
  return {
    sede: riepilogo.pickupBranch,
    tipo: riepilogo.isCommercial ? "furgone" : "auto",
    pagamento: riepilogo.payNowFull ? "ora" : "al ritiro",
    categoria: riepilogo.categoryCode,
    modello: riepilogo.categoryCode,
  };
}

/**
 * Prenotazione pagata e confermata: «purchase» a GA4 con il consenso alle statistiche (solo a GA4, `send_to`), e UN SOLO
 * evento di acquisto a Google Ads («conversion», con l'etichetta di src/lib/sito/conversione-ads.ts) con quello alla
 * pubblicità; spento finché ID ed etichetta non ci sono. Codice prenotazione come transaction_id, mai dati della persona. Una volta sola per codice e per ciascuno: se il cliente accetta sulla pagina di conferma parte allora, e se
 * prima accetta una voce e poi l'altra la prima non si ripete. Mai sulla semplice bozza, mai senza consenso.
 */
export function trackBookingConversion(input: { reservationCode: string; value: number; currency?: string; dettagli?: DettagliAcquisto | null }) {
  const c = consensoAttuale();
  const currency = input.currency ?? "EUR";
  const manda = (account: string, nome: string, params: Record<string, unknown>) => {
    if (!inLocale() && !configurati.has(account)) return;
    if (alreadyFired(`${nome}:${input.reservationCode}`) || registraInLocale(nome, params)) return;
    gtag("event", nome, params);
  };
  const dati = { transaction_id: input.reservationCode, value: input.value, currency };
  // (18/12/2026, A2) A GA4 anche il mezzo e i parametri `sede`, `tipo`, `pagamento`; a Google Ads solo valore e codice.
  const d = input.dettagli;
  const dettagli = d
    ? {
        sede: d.sede,
        tipo: d.tipo,
        pagamento: d.pagamento,
        items: [{ item_id: d.categoria, item_name: d.modello || d.categoria, item_category: d.tipo, item_variant: d.sede, price: input.value, quantity: 1 }],
      }
    : {};
  if (statistiche(c) && GA4_ID) manda(GA4_ID, "purchase", { ...dati, ...dettagli, send_to: GA4_ID });
  if (pubblicita(c) && CONVERSIONE) manda(CONVERSIONE.account, "conversion", { ...dati, send_to: CONVERSIONE.sendTo });
}
