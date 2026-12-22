import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Ô chọn ngày kiểu Việt Nam: luôn hiện dd/mm/yyyy (không phụ thuộc ngôn ngữ trình duyệt),
 * gõ tay được (tự chèn "/") hoặc bấm nút lịch để chọn; lịch có chọn nhanh tháng / năm.
 * Giá trị vào / ra vẫn là "yyyy-mm-dd" giống <input type="date"> để không phải đổi API.
 */
interface Props {
  value: string;
  onChange: (isoDate: string) => void;
  id?: string;
  invalid?: boolean;
  /** Không cho chọn sau ngày này (mặc định: hôm nay) */
  max?: Date;
  minYear?: number;
  /** Câu báo lỗi khi chọn sau `max` (mặc định: "Chỉ chọn ngày từ năm … đến …") */
  maxMessage?: string;
  /** Báo cho form biết ô đang có lỗi ("" = hợp lệ), để chặn Lưu với ô không bắt buộc */
  onErrorChange?: (message: string) => void;
  className?: string;
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WEEKDAYS_EN = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoToVn = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** "dd/mm/yyyy" → Date nếu là ngày có thật, ngược lại null */
function parseVn(text: string): Date | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}

/** Chỉ giữ chữ số và tự chèn "/" sau ngày và tháng */
function maskInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function VnDateInput({ value, onChange, id, invalid, max, minYear = 1900, maxMessage, onErrorChange, className }: Props) {
  const { tr, lang } = useLanguage();
  const maxTime = max ? startOfDay(max).getTime() : startOfDay(new Date()).getTime();
  const maxDate = useMemo(() => new Date(maxTime), [maxTime]);
  const [text, setText] = useState(isoToVn(value));
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const selected = value ? parseVn(isoToVn(value)) : null;
  // Tháng hiện ra khi mở lịch lần đầu: gần mốc tối đa, không vượt khỏi [minYear, max]
  const defaultView = () => {
    const y = Math.max(minYear, maxDate.getFullYear() - 10);
    return { year: y, month: y === maxDate.getFullYear() ? maxDate.getMonth() : 0 };
  };
  const [view, setView] = useState(() =>
    selected ? { year: selected.getFullYear(), month: selected.getMonth() } : defaultView(),
  );

  // Đồng bộ khi form nạp / reset giá trị từ bên ngoài (bỏ qua giá trị do chính ô này vừa phát ra,
  // để không xoá chữ người dùng đang gõ dở)
  const lastEmitted = useRef(value);
  useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    setText(isoToVn(value));
    setError("");
  }, [value]);

  useEffect(() => {
    onErrorChange?.(error);
  }, [error]); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = (iso: string) => {
    lastEmitted.current = iso;
    onChange(iso);
  };

  const commit = (d: Date | null, raw: string) => {
    if (!raw.trim()) {
      setError("");
      emit("");
      return;
    }
    if (!d) {
      setError(tr("Ngày không hợp lệ, nhập theo dạng dd/mm/yyyy.", "Invalid date, use the format dd/mm/yyyy."));
      emit("");
      return;
    }
    if (d.getFullYear() < minYear) {
      setError(tr(`Chỉ chọn ngày từ năm ${minYear} trở về sau.`, `Only dates from ${minYear} onwards.`));
      emit("");
      return;
    }
    if (d > maxDate) {
      setError(maxMessage ?? tr(`Chỉ chọn ngày từ năm ${minYear} đến ${isoToVn(toIso(maxDate))}.`, `Only dates from ${minYear} to ${isoToVn(toIso(maxDate))}.`));
      emit("");
      return;
    }
    setError("");
    emit(toIso(d));
  };

  const pick = (d: Date) => {
    setText(isoToVn(toIso(d)));
    commit(d, "x");
    setOpen(false);
  };

  // Giữ tháng đang xem trong khoảng [01/minYear, tháng của max]
  const clampView = (year: number, month: number) => {
    const idx = Math.min(
      Math.max(year * 12 + month, minYear * 12),
      maxDate.getFullYear() * 12 + maxDate.getMonth(),
    );
    return { year: Math.floor(idx / 12), month: idx % 12 };
  };
  const atStart = view.year * 12 + view.month <= minYear * 12;
  const atEnd = view.year * 12 + view.month >= maxDate.getFullYear() * 12 + maxDate.getMonth();

  const openCalendar = (next: boolean) => {
    if (next) {
      const base = selected ?? parseVn(text);
      setView(base ? clampView(base.getFullYear(), base.getMonth()) : defaultView());
    }
    setOpen(next);
  };

  const shiftMonth = (delta: number) => setView((v) => clampView(v.year, v.month + delta));

  // Lưới ngày: tuần bắt đầu từ Thứ 2
  const first = new Date(view.year, view.month, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(view.year, view.month, i + 1)),
  ];
  const years = Array.from({ length: maxDate.getFullYear() - minYear + 1 }, (_, i) => maxDate.getFullYear() - i);
  const showError = error || "";

  return (
    <div className={className}>
      <div
        className={`flex items-center rounded-lg border transition ${
          invalid || showError ? "border-rose-400 bg-rose-50/30" : "border-slate-300 focus-within:border-blue-500"
        }`}
      >
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/yyyy"
          value={text}
          onChange={(e) => {
            const next = maskInput(e.target.value);
            setText(next);
            if (next.length === 10) commit(parseVn(next), next);
            else if (!next) commit(null, "");
          }}
          onBlur={() => commit(parseVn(text), text)}
          className="w-full bg-transparent px-3 py-2 text-xs outline-none"
        />
        <Popover open={open} onOpenChange={openCalendar}>
          <PopoverTrigger
            type="button"
            aria-label={tr("Mở lịch chọn ngày", "Open date picker")}
            className="mr-1 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
          >
            <CalendarDays className="h-4 w-4" />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 bg-white p-3 text-slate-800">
            <div className="flex items-center justify-between gap-1">
              <button type="button" aria-label={tr("Tháng trước", "Previous month")} disabled={atStart} onClick={() => shiftMonth(-1)} className="rounded-md p-1 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex gap-1">
                <select
                  aria-label={tr("Tháng", "Month")}
                  value={view.month}
                  onChange={(e) => setView((v) => clampView(v.year, Number(e.target.value)))}
                  className="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-xs"
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i} value={i} disabled={view.year === maxDate.getFullYear() && i > maxDate.getMonth()}>
                      {tr("Tháng", "Month")} {i + 1}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={tr("Năm", "Year")}
                  value={view.year}
                  onChange={(e) => setView((v) => clampView(Number(e.target.value), v.month))}
                  className="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-xs"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <button type="button" aria-label={tr("Tháng sau", "Next month")} disabled={atEnd} onClick={() => shiftMonth(1)} className="rounded-md p-1 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-7 gap-0.5 text-center text-[11px] font-semibold text-slate-500">
              {(lang === "en" ? WEEKDAYS_EN : WEEKDAYS).map((w) => (
                <div key={w} className="py-1">{w}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
              {cells.map((d, i) => {
                if (!d) return <div key={`e${i}`} />;
                const disabled = d > maxDate || d.getFullYear() < minYear;
                const isSelected = !!selected && toIso(d) === toIso(selected);
                return (
                  <button
                    key={toIso(d)}
                    type="button"
                    disabled={disabled}
                    onClick={() => pick(d)}
                    className={`rounded-md py-1.5 ${
                      isSelected
                        ? "bg-blue-600 font-semibold text-white"
                        : disabled
                          ? "cursor-not-allowed text-slate-300"
                          : "hover:bg-blue-50 hover:text-blue-700"
                    }`}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      </div>
      {showError && <p className="mt-1 text-[11px] text-rose-500">{showError}</p>}
    </div>
  );
}

export default VnDateInput;
