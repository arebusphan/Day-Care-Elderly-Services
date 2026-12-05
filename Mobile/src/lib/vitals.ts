import type { Tone } from "@/components/ui";

/** Ngưỡng cảnh báo giống BE (CareLogService.Check): [thấp, cao] — ngoài khoảng là bất thường */
export const VITAL_RANGES: Record<string, [low: number, high: number]> = {
  systolicBp: [90, 140],
  diastolicBp: [60, 90],
  heartRate: [50, 110],
  spO2: [95, 101],
  temperature: [35.5, 37.5],
  bloodGlucose: [3.9, 11.1],
};

export type VitalLevel = "low" | "high" | "ok";
export const levelOf = (key: string, value: unknown): VitalLevel | null => {
  const v = typeof value === "number" ? value : Number(value);
  const r = VITAL_RANGES[key];
  if (!r || value == null || value === "" || Number.isNaN(v)) return null;
  return v < r[0] ? "low" : v >= r[1] ? "high" : "ok";
};

/** "152/95" → mức của huyết áp (lấy mức xấu hơn của tâm thu / tâm trương) */
export const bpLevel = (bp: string | null | undefined): VitalLevel | null => {
  if (!bp || !bp.includes("/")) return null;
  const [sys, dia] = bp.split("/").map((x) => x.trim());
  const a = levelOf("systolicBp", sys || null), b = levelOf("diastolicBp", dia || null);
  if (!a && !b) return null;
  return a === "high" || b === "high" ? "high" : a === "low" || b === "low" ? "low" : "ok";
};

export const levelBadge = (l: VitalLevel): [string, Tone] => l === "high" ? ["Cao", "red"] : l === "low" ? ["Thấp", "orange"] : ["Ổn", "green"];

/** Mức chung của 1 lần đo (bất kỳ chỉ số nào bất thường → bất thường) */
export const entryLevel = (data: Record<string, unknown> | null | undefined): VitalLevel | null => {
  const levels = Object.keys(VITAL_RANGES).map((k) => levelOf(k, data?.[k])).filter(Boolean) as VitalLevel[];
  if (!levels.length) return null;
  return levels.includes("high") ? "high" : levels.includes("low") ? "low" : "ok";
};
