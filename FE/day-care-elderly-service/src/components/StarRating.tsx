import { Star } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";

/** Chấm sao 1–5 (readOnly để chỉ hiển thị) */
export function StarRating({
  value,
  onChange,
  readOnly,
  size = "md",
  label,
}: {
  value: number;
  onChange?: (v: number) => void;
  readOnly?: boolean;
  size?: "sm" | "md" | "lg";
  label?: string;
}) {
  const { tr } = useLanguage();
  const cls = size === "lg" ? "size-7" : size === "sm" ? "size-3.5" : "size-5";
  return (
    <div className="inline-flex items-center gap-0.5" role={readOnly ? "img" : "radiogroup"} aria-label={label ?? tr(`${value} trên 5 sao`, `${value} out of 5 stars`)}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= value;
        const icon = <Star className={`${cls} ${on ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />;
        return readOnly ? (
          <span key={n}>{icon}</span>
        ) : (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} sao`}
            onClick={() => onChange?.(n)}
            className="rounded p-0.5 transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500"
          >
            {icon}
          </button>
        );
      })}
    </div>
  );
}

export default StarRating;
