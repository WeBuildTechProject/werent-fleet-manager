/**
 * Avviso: messaggio breve in basso che sparisce da solo (come `#avviso` della demo), letto dai lettori di schermo
 * (aria-live). Uso: `const { mostra } = useAvviso(); mostra("Lingua: italiano.")`.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ValoreAvviso = { mostra: (testo: string, durataMs?: number) => void };
const Contesto = createContext<ValoreAvviso>({ mostra: () => {} });

export function AvvisoProvider({ children }: { children: ReactNode }) {
  const [testo, setTesto] = useState("");
  const [visibile, setVisibile] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mostra = useCallback((nuovo: string, durataMs = 3500) => {
    clearTimeout(timer.current);
    setTesto(nuovo);
    setVisibile(true);
    timer.current = setTimeout(() => setVisibile(false), durataMs);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Contesto.Provider value={{ mostra }}>
      {children}
      <div className={`avviso${visibile ? " mostra" : ""}`} role="status" aria-live="polite">
        {testo}
      </div>
    </Contesto.Provider>
  );
}

export function useAvviso(): ValoreAvviso {
  return useContext(Contesto);
}
