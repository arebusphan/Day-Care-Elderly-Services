import {
  careTypeLabels, dataFieldLabels, formatDataValue, incidentStatusLabels, incidentTypeLabels, severityLabels,
} from "../lib/careLogLabels";
import { STATUS_LABELS } from "../services/scheduleService";
import type { Lang } from "./dictionary";

/** Bản tiếng Anh của các nhãn enum dùng ở màn gia đình (khóa giống bản tiếng Việt) */
const EN = {
  careType: {
    MEAL: "Meal", HYGIENE: "Hygiene", NAP: "Rest", MOOD: "Mood", ACTIVITY: "Activity", NOTE: "Note",
    VITALS: "Vital signs", MEDICATION: "Medication", MEDICAL_DONE: "Medical check completed", CLOSE: "Day closed",
    SKIP: "Activity skipped", ADDON: "Additional service",
  } as Record<string, string>,
  severity: { Low: "Low", Medium: "Medium", High: "High", Critical: "Critical" } as Record<string, string>,
  incidentStatus: { Open: "Open", InProgress: "In progress", Resolved: "Resolved" } as Record<string, string>,
  incidentType: {
    VITALS_ALERT: "Vital signs alert", STROKE: "Suspected stroke", LOST: "Missing", FALL: "Fall", OTHER: "Other incident",
  } as Record<string, string>,
  schedule: { Done: "Done", Skipped: "Skipped", Overdue: "Late", Pending: "Not done" } as Record<string, string>,
  dose: { Given: "Taken", Refused: "Refused", Missed: "Missed", Pending: "Not taken" } as Record<string, string>,
  dropoff: {
    Pending: "Waiting for home confirmation",
    Confirmed: "Family confirmed arrival home",
    AutoConfirmed: "Auto-confirmed home (after 9 PM)",
  } as Record<string, string>,
  field: {
    systolicBp: ["Systolic BP", "mmHg"], diastolicBp: ["Diastolic BP", "mmHg"], heartRate: ["Heart rate", "bpm"],
    spO2: ["SpO₂", "%"], temperature: ["Temperature", "°C"], bloodGlucose: ["Blood glucose", "mmol/L"], weight: ["Weight", "kg"],
    medicationName: ["Medication", ""], dosage: ["Dose", ""], status: ["Status", ""], portion: ["Portion", ""], severity: ["Alert level", ""],
  } as Record<string, [string, string]>,
  portion: { full: "Ate all", most: "Ate most", half: "Ate half", little: "Ate little", none: "Did not eat" } as Record<string, string>,
};

export interface CareLabels {
  careType: (k: string) => string;
  severity: (k: string) => string;
  incidentStatus: (k: string) => string;
  incidentType: (k: string) => string;
  schedule: (k: string) => string;
  dose: (k: string, fallback: string) => string;
  dropoff: (k: string, fallback: string) => string;
  field: (k: string) => { label: string; unit?: string };
  dataValue: (k: string, v: unknown) => string;
}

export function careLabels(lang: Lang): CareLabels {
  const en = lang === "en";
  const pick = (vi: Record<string, string>, e: Record<string, string>) => (k: string) => (en ? e[k] : vi[k]) ?? k;
  return {
    careType: pick(careTypeLabels, EN.careType),
    severity: pick(severityLabels, EN.severity),
    incidentStatus: pick(incidentStatusLabels, EN.incidentStatus),
    incidentType: pick(incidentTypeLabels, EN.incidentType),
    schedule: pick(STATUS_LABELS as Record<string, string>, EN.schedule),
    dose: (k, fallback) => (en ? EN.dose[k] : undefined) ?? fallback,
    dropoff: (k, fallback) => (en ? EN.dropoff[k] : undefined) ?? fallback,
    field: (k) => {
      if (en && EN.field[k]) return { label: EN.field[k][0], unit: EN.field[k][1] || undefined };
      return dataFieldLabels[k] ?? { label: k };
    },
    dataValue: (k, v) => {
      const raw = String(v);
      if (en) {
        if (k === "severity") return EN.severity[raw] ?? raw;
        if (k === "status") return EN.dose[raw] ?? raw;
        if (k === "portion") return EN.portion[raw] ?? raw;
        const u = EN.field[k]?.[1];
        return u ? `${raw} ${u}` : raw;
      }
      return formatDataValue(k, v);
    },
  };
}
