/**
 * Area cliente, «I miei dati» (pacchetto P8, scheda «dati» della demo), collegata al gestionale 1.0.259 (API-SITO
 * §3quinquies punto 5). Si cambiano solo telefono, lingua delle comunicazioni, indirizzo e consenso alle offerte (gli
 * unici campi che `PATCH /member/profilo` accetta); nome, ragione sociale, codice fiscale, email e documenti si cambiano
 * solo al banco (`lockedFields`) e qui restano in sola lettura. Si mandano solo i campi cambiati.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useState, type FormEvent } from "react";

import { AvvisoErrore, ConSessione, LETTURA, TestaArea, useErroreArea, useUltimoValido } from "@/components/sito/area";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { CODICI_LINGUA, LINGUE } from "@/i18n/lingue";
import { mostraConsensoProfilo } from "@/lib/sito/consenso-marketing";
import { areaProfilo, areaProfiloSalva, type AreaProfilo, type ModificaProfilo } from "@/lib/sito/area";
import { codiceEccezione } from "@/lib/sito/chiamate";
import { dataLunga } from "@/lib/sito/formati";
import { paginaPrivata } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/area/profilo")({
  ...paginaPrivata("/area/profilo", "sito.area.scheda.profilo", CHIAVI_AREA),
  component: Pagina,
});

function Pagina() {
  const { lingua, testi } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto />
    </LinguaProvider>
  );
}

function Contenuto() {
  const { t } = useLingua();
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaArea scheda="profilo" titolo={t("sito.area.scheda.profilo")} sotto={t("sito.area.profilo_sotto")} />
      <div className="contenitore area-corpo">
        <ConSessione>
          <Profilo />
        </ConSessione>
      </div>
    </main>
  );
}

type Valori = { phone: string; language: string; addressLine: string; postalCode: string; city: string; province: string; country: string; marketingConsent: boolean };
const daProfilo = (p: AreaProfilo): Valori => ({
  phone: p.phone ?? "",
  language: p.language && (CODICI_LINGUA as readonly string[]).includes(p.language) ? p.language : "it",
  addressLine: p.address.line ?? "",
  postalCode: p.address.postalCode ?? "",
  city: p.address.city ?? "",
  province: p.address.province ?? "",
  country: p.address.country ?? "",
  marketingConsent: p.consents.marketing,
});

/** Solo i campi cambiati, nella forma che il gestionale accetta (testo vuoto = togli il dato). */
function cambiati(prima: Valori, ora: Valori): ModificaProfilo {
  const out: ModificaProfilo = {};
  for (const k of ["phone", "addressLine", "postalCode", "city", "province"] as const) if (prima[k].trim() !== ora[k].trim()) out[k] = ora[k].trim() || null;
  if (prima.language !== ora.language) out.language = ora.language as ModificaProfilo["language"];
  if (prima.country.trim().toUpperCase() !== ora.country.trim().toUpperCase() && ora.country.trim()) out.country = ora.country.trim().toUpperCase();
  if (prima.marketingConsent !== ora.marketingConsent) out.marketingConsent = ora.marketingConsent;
  return out;
}

function Profilo() {
  const { t, info } = useLingua();
  const id = useId();
  const leggi = useServerFn(areaProfilo);
  const salva = useServerFn(areaProfiloSalva);
  const testoErrore = useErroreArea();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["area-profilo"], queryFn: () => leggi(), ...LETTURA });
  const { dati: p, errore: erroreLettura } = useUltimoValido(q);
  const [valori, setValori] = useState<Valori | null>(null);
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [salvato, setSalvato] = useState(false);
  useEffect(() => {
    // Solo la prima volta: una rilettura non copre quello che il cliente sta scrivendo (dopo il salvataggio ci pensa invia).
    if (p) setValori((v) => v ?? daProfilo(p));
  }, [p]);

  if (q.isPending || (p && !valori)) return <p className="nota-piccola">{t("sito.area.caricamento")}</p>;
  if (!p || !valori) return <AvvisoErrore codice={erroreLettura} />;

  const imposta = <K extends keyof Valori>(k: K, v: Valori[K]) => {
    setSalvato(false);
    setValori({ ...valori, [k]: v });
  };
  const telefonoSbagliato = valori.phone.trim() !== "" && valori.phone.trim().length < 5;
  const paeseSbagliato = valori.country.trim() !== "" && !/^[A-Za-z]{2}$/.test(valori.country.trim());

  const invia = async (e: FormEvent) => {
    e.preventDefault();
    setProva(true);
    setErrore(null);
    setSalvato(false);
    if (telefonoSbagliato || paeseSbagliato || occupato) return;
    const modifica = cambiati(daProfilo(p), valori);
    if (!Object.keys(modifica).length) return setSalvato(true);
    setOccupato(true);
    try {
      const r = await salva({ data: modifica });
      if (r.ok) {
        qc.setQueryData(["area-profilo"], r);
        setValori(daProfilo(r.data));
        setSalvato(true);
        setProva(false);
      } else if (r.code === "member_auth") window.location.reload();
      else setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setOccupato(false);
    }
  };

  const nome = p.kind === "azienda" ? p.companyName : [p.firstName, p.lastName].filter(Boolean).join(" ");
  const campo = (k: "phone" | "addressLine" | "postalCode" | "city" | "province" | "country", extra: { auto?: string; max: number; ltr?: boolean; sbagliato?: boolean; aiuto?: string }) => (
    <div className={`campo${k === "addressLine" ? " campo--largo" : ""}`}>
      <label htmlFor={`${id}-${k}`}>{t(`sito.profilo.${k}`)}</label>
      <input
        id={`${id}-${k}`}
        value={valori[k]}
        maxLength={extra.max}
        autoComplete={extra.auto ?? "off"}
        type={k === "phone" ? "tel" : "text"}
        dir={extra.ltr ? "ltr" : undefined}
        autoCapitalize={k === "country" ? "characters" : undefined}
        aria-invalid={(prova && extra.sbagliato) || undefined}
        aria-describedby={extra.aiuto ? `${id}-${k}-aiuto` : undefined}
        onChange={(e) => imposta(k, e.target.value)}
      />
      {extra.aiuto ? (
        <span className="campo__aiuto" id={`${id}-${k}-aiuto`}>
          {extra.aiuto}
        </span>
      ) : null}
    </div>
  );

  return (
    <div className="area-griglia area-griglia--larga">
      {erroreLettura ? (
        <div style={{ gridColumn: "1 / -1" }}>
          <AvvisoErrore codice={erroreLettura} />
        </div>
      ) : null}
      <section className="carta" aria-labelledby="t-dati">
        <h2 id="t-dati" className="area-h2">{t("sito.area.dati_t")}</h2>
        <dl className="orari">
          <dt>{p.kind === "azienda" ? t("sito.profilo.ragione_sociale") : t("sito.area.nome")}</dt>
          <dd>{nome || "—"}</dd>
          <dt>{t("sito.prenota.email")}</dt>
          <dd>
            <bdi dir="ltr">{p.email ?? "—"}</bdi>
          </dd>
        </dl>
        <p className="nota-piccola" style={{ marginTop: 12 }}>
          <Icona nome="lucchetto" /> {t("sito.profilo.bloccati")}
        </p>
      </section>
      <form className="carta blocco" onSubmit={invia} noValidate aria-labelledby="t-modifica">
        <h2 id="t-modifica" className="area-h2">{t("sito.profilo.modifica_t")}</h2>
        <div className="campi campi--2">
          {campo("phone", { auto: "tel", max: 40, ltr: true, sbagliato: telefonoSbagliato })}
          <div className="campo">
            <label htmlFor={`${id}-language`}>{t("sito.profilo.language")}</label>
            <select id={`${id}-language`} value={valori.language} onChange={(e) => imposta("language", e.target.value)}>
              {LINGUE.map((l) => (
                <option key={l.codice} value={l.codice} lang={l.tag}>
                  {l.nome}
                </option>
              ))}
            </select>
          </div>
          {campo("addressLine", { auto: "street-address", max: 200 })}
          {campo("postalCode", { auto: "postal-code", max: 20, ltr: true })}
          {campo("city", { auto: "address-level2", max: 80 })}
          {campo("province", { auto: "address-level1", max: 40 })}
          {campo("country", { auto: "country", max: 2, ltr: true, sbagliato: paeseSbagliato, aiuto: t("sito.profilo.country_aiuto") })}
        </div>
        <fieldset className="profilo-consensi">
          <legend>{t("sito.area.consensi_t")}</legend>
          <p className="nota-piccola">
            {p.consents.privacyNoticeAt ? t("sito.profilo.privacy_vista", { data: dataLunga(p.consents.privacyNoticeAt, info.locale) }) : t("sito.profilo.privacy_mai")}
          </p>
          {mostraConsensoProfilo(p.consents.marketing) ? (
            <label className="consenso" htmlFor={`${id}-mkt`}>
              <input id={`${id}-mkt`} type="checkbox" checked={valori.marketingConsent} onChange={(e) => imposta("marketingConsent", e.target.checked)} />
              <span>{t("sito.registrati.offerte")}</span>
            </label>
          ) : null}
        </fieldset>
        {prova && (telefonoSbagliato || paeseSbagliato) ? (
          <p className="campo__errore" role="alert">
            {t("sito.registrati.controlla")}
          </p>
        ) : null}
        {errore ? (
          <p className="campo__errore" role="alert">
            {errore}
          </p>
        ) : null}
        <div aria-live="polite">
          {salvato ? (
            <p className="avviso-riga" role="status">
              <Icona nome="check" />
              <span>{t("sito.profilo.salvato")}</span>
            </p>
          ) : null}
        </div>
        <div>
          <button type="submit" className="btn btn--primario" disabled={occupato} aria-disabled={occupato}>
            {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="check" />}
            {t("sito.profilo.salva")}
          </button>
        </div>
      </form>
    </div>
  );
}
