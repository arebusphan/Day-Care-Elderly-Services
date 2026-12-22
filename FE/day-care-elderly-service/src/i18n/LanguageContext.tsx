import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { DICT } from "./dictionary";
import type { Lang, TKey } from "./dictionary";

const STORAGE_KEY = "daycare-lang";

interface LanguageValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Tra từ điển; có thể truyền tham số {name} */
  t: (key: TKey, params?: Record<string, string | number>) => string;
  /** Dịch nhanh tại chỗ: tr("tiếng Việt", "English") — dùng cho các màn có nhiều chữ */
  tr: (vi: string, en: string) => string;
  /** Locale cho Intl / toLocaleString */
  locale: string;
}

const LanguageContext = createContext<LanguageValue | null>(null);

/** Dùng khi component nằm ngoài <LanguageProvider> (vai trò khác): luôn tiếng Việt */
const FALLBACK: LanguageValue = {
  lang: "vi",
  setLang: () => {},
  locale: "vi-VN",
  tr: (viText) => viText,
  t: (key, params) => {
    let s: string = DICT.vi[key] ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  },
};

const readInitial = (): Lang => (localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "vi");

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitial);

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(STORAGE_KEY, l);
    document.documentElement.lang = l;
    setLangState(l);
  }, []);

  const value = useMemo<LanguageValue>(() => ({
    lang,
    setLang,
    locale: lang === "en" ? "en-GB" : "vi-VN",
    tr: (viText, enText) => (lang === "en" ? enText : viText),
    t: (key, params) => {
      let s: string = DICT[lang][key] ?? DICT.vi[key] ?? key;
      if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    },
  }), [lang, setLang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLanguage(): LanguageValue {
  return useContext(LanguageContext) ?? FALLBACK;
}
