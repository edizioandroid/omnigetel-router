import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "pt";
type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (en: string, pt: string) => string;
  locale: string;
};
const I18n = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    const s = localStorage.getItem("omnigetel_lang");
    if (s === "pt" || s === "en") setLangState(s);
  }, []);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem("omnigetel_lang", l);
  }, []);
  const t = useCallback((en: string, pt: string) => (lang === "pt" ? pt : en), [lang]);
  return (
    <I18n.Provider value={{ lang, setLang, t, locale: lang === "pt" ? "pt-BR" : "en-US" }}>
      {children}
    </I18n.Provider>
  );
}
export function useI18n() {
  const c = useContext(I18n);
  if (!c) throw new Error("no i18n");
  return c;
}
