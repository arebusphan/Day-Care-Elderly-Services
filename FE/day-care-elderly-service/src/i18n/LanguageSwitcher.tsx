import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useLanguage } from "./LanguageContext";
import type { Lang } from "./dictionary";

const FlagVN = () => (
  <svg width="26" height="18" viewBox="0 0 30 20" aria-hidden="true">
    <rect width="30" height="20" rx="3" fill="#da251d" />
    <polygon fill="#ffff00" points="15,4 16.76,9.24 22.3,9.27 17.85,12.54 19.53,17.8 15,14.6 10.47,17.8 12.15,12.54 7.7,9.27 13.24,9.24" />
  </svg>
);
const FlagGB = () => (
  <svg width="26" height="18" viewBox="0 0 60 40" aria-hidden="true">
    <clipPath id="gbclip"><rect width="60" height="40" rx="5" /></clipPath>
    <g clipPath="url(#gbclip)">
      <rect width="60" height="40" fill="#012169" />
      <path d="M0,0 60,40 M60,0 0,40" stroke="#fff" strokeWidth="8" />
      <path d="M0,0 60,40 M60,0 0,40" stroke="#c8102e" strokeWidth="3" />
      <path d="M30,0V40M0,20H60" stroke="#fff" strokeWidth="13" />
      <path d="M30,0V40M0,20H60" stroke="#c8102e" strokeWidth="8" />
    </g>
  </svg>
);

const OPTIONS: { lang: Lang; label: string; Flag: () => React.ReactElement }[] = [
  { lang: "vi", label: "Tiếng Việt", Flag: FlagVN },
  { lang: "en", label: "English", Flag: FlagGB },
];

/** Nút chọn ngôn ngữ trên header (Tiếng Việt / English) */
export function LanguageSwitcher() {
  const { lang, setLang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = OPTIONS.find((o) => o.lang === lang) ?? OPTIONS[0];

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div className="fh-lang" ref={box}>
      <button className="fh-lang-btn" title={t("lang.tooltip")} onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open}>
        <current.Flag />
        <span>{current.label}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="fh-lang-menu" role="listbox">
          {OPTIONS.map((o) => (
            <button key={o.lang} role="option" aria-selected={o.lang === lang} className={o.lang === lang ? "on" : ""} onClick={() => { setLang(o.lang); setOpen(false); }}>
              <o.Flag />{o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default LanguageSwitcher;
