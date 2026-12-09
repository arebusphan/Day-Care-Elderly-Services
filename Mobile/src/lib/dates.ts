// Ngày dạng "YYYY-MM-DD" (không kèm giờ) – tính theo lịch, không đổi múi giờ nên không bị lệch ngày.

const pad = (n: number) => String(n).padStart(2, "0");

/** Hôm nay theo giờ Việt Nam (giống BE VietnamTime.Today), dạng YYYY-MM-DD */
export function todayVN(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value;
    if (get("year") && get("month") && get("day")) return `${get("year")}-${get("month")}-${get("day")}`;
  } catch { /* máy không hỗ trợ Intl múi giờ: dùng giờ máy */ }
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const parseIso = (v: string): [number, number, number] => { const [y, m, d] = v.slice(0, 10).split("-").map(Number); return [y, m, d]; };
export const toIso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
/** 0 = Chủ nhật … 6 = Thứ bảy */
export const dowOf = (v: string) => { const [y, m, d] = parseIso(v); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const addDays = (v: string, n: number) => { const [y, m, d] = parseIso(v); const x = new Date(Date.UTC(y, m - 1, d + n)); return toIso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };

/** Cuối kỳ đăng ký theo tháng: cùng ngày tháng sau trừ 1 ngày (giống web) */
export function monthEnd(start: string): string {
  const [y, m, d] = parseIso(start);
  const x = new Date(Date.UTC(y, m, d - 1)); // tháng m (0-based) = tháng sau
  return toIso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
}

/** Các ngày trong [start, end] rơi vào thứ cho trước (0 = CN … 6 = T7) */
export function datesIn(start: string, end: string, days: number[]): string[] {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) if (days.includes(dowOf(d))) out.push(d);
  return out;
}

/** 25/12/2026 */
export const fmtVN = (v?: string | null) => { if (!v) return ""; const [y, m, d] = parseIso(v); return `${pad(d)}/${pad(m)}/${y}`; };
const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
/** T6, 25/12 */
export const dayLabelVN = (v: string) => { const [, m, d] = parseIso(v); return `${WEEKDAY[dowOf(v)]}, ${pad(d)}/${pad(m)}`; };
/** T6, 25/12/2026 */
export const fullDayLabelVN = (v: string) => `${WEEKDAY[dowOf(v)]}, ${fmtVN(v)}`;
