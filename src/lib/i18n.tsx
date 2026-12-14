import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Lang = "it" | "en";

const STORAGE_KEY = "werent.lang";

type I18nValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** t(testoIT, testoEN) — traduzione inline, senza librerie i18n pesanti. */
  t: (it: string, en: string) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

/**
 * `lingua`: (P2, 14/12/2026) nelle pagine nuove a 9 lingue la lingua la decide l'indirizzo; qui arriva già ridotta a
 * it/en per i componenti di prima. In quel caso non si tocca <html lang> (lo scrive __root.tsx).
 */
export function I18nProvider({ children, lingua }: { children: ReactNode; lingua?: Lang | undefined }) {
  // Default IT lato SSR: evita mismatch di idratazione. La lingua salvata
  // viene applicata in un effect dopo l'hydration.
  const [stato, setLangState] = useState<Lang>("it");
  const lang = lingua ?? stato;

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "it") setLangState(stored);
  }, []);

  useEffect(() => {
    if (lingua === undefined) document.documentElement.lang = lang;
  }, [lang, lingua]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage non disponibile: la lingua resta solo in memoria */
    }
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      setLang,
      t: (it: string, en: string) => (lang === "en" ? en : it),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n deve essere usato dentro <I18nProvider>");
  return ctx;
}
