import { careTypeLabels } from "../../../lib/careLogLabels";
import type { ScheduleItem, ScheduleStatus } from "../../../services/scheduleService";

/** Mục staff sửa được: các loại ghi tay + bỏ qua (không sửa chỉ số, thuốc, xác nhận / chốt ngày) */
export const DOSE_ACTION_LABEL = { Given: "Đã uống", Refused: "Từ chối", Missed: "Thiếu thuốc" } as const;
export const EDITABLE_TYPES = ["MEAL", "HYGIENE", "NAP", "MOOD", "ACTIVITY", "NOTE", "SKIP"];
export const MAX_PHOTOS = 5;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const filterValidImageFiles = (files: FileList) => {
  const arr = Array.from(files);
  const valid = arr.filter((f) => ALLOWED_IMAGE_TYPES.includes(f.type) && f.size <= 5 * 1024 * 1024);
  return { valid, hasInvalid: valid.length < arr.length };
};

export const statusClass: Record<ScheduleStatus, string> = {
  Done: "bg-emerald-50 text-emerald-700",
  Skipped: "bg-slate-100 text-slate-600",
  Overdue: "bg-rose-50 text-rose-700",
  Pending: "bg-amber-50 text-amber-800",
};

export const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export const typeLabels = careTypeLabels;
/** Loại staff tự ghi được (CareLogTypes.Manual ở BE). */
export const MANUAL_TYPES = ["MEAL", "HYGIENE", "NAP", "MOOD", "ACTIVITY", "NOTE"];

/** Hộp thoại đang mở: chốt ngày, đóng sự cố (cần kết quả xử lý), bỏ qua hoạt động trong lịch (cần lý do). */
export type PendingDialog = { kind: "close" } | { kind: "skip"; item: ScheduleItem } | null;

export const timeLabel = (value: string) => new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
export type CareSection = "schedule" | "additional" | "journal" | "health" | "medication" | "incidents";
export type PeopleFilter = "all" | "open" | "warn" | "med";
/** "Không", "Không có", "N/A"… nghĩa là không dị ứng: không hiện huy hiệu */
export const hasAllergy = (value: string | null | undefined) => !!value && !/^(không( có)?|khong( co)?|none|n\/a|-+)$/i.test(value.trim());
export const initialsOf = (fullName: string) => { const parts = fullName.trim().split(/\s+/); return ((parts.length > 1 ? parts[0][0] : "") + parts[parts.length - 1][0]).toUpperCase(); };
/** Bỏ dấu để gõ "tam" vẫn tìm ra "Tâm" */
export const normalizeText = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export const errorMessage = (error: any, fallback: string) => {
  const data = error?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  const validationErrors = data?.errors ?? data?.Errors;
  if (Array.isArray(validationErrors) && validationErrors.length) return validationErrors.join("; ");
  if (validationErrors && typeof validationErrors === "object") {
    const validationMessages = Object.values(validationErrors).flatMap((value) => Array.isArray(value) ? value : [value]).filter((value) => typeof value === "string");
    if (validationMessages.length) return validationMessages.join("; ");
  }
  const message = data?.message ?? data?.Message ?? data?.detail ?? data?.title;
  if (typeof message === "string" && message.trim()) return message;
  return error?.response?.status ? `${fallback} (HTTP ${error.response.status})` : fallback;
};

/** Mục nhật ký đang sửa tại chỗ; ảnh / video chỉ đổi thật khi bấm Lưu sửa */
export interface EditingEntry {
  id: number;
  description: string;
  notes: string;
  internal: boolean;
  reason: string;
  removeIds: number[];
  newPhotos: File[];
  newVideo: File | null;
}

/** Yêu cầu mở form đo chỉ số của 1 cụ, gắn sẵn hoạt động trong lịch */
export interface VitalsRequest {
  elderlyId: number;
  item: import("../../../services/scheduleService").ScheduleItem;
}
