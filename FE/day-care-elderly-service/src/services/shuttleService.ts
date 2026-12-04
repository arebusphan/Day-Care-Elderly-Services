import api from "./api";
import type { ApiResponse } from "../types/common";

/** Dịch vụ đưa đón — bản gọn (BE: ShuttleController) */
export type ShuttleDirection = "Pickup" | "Dropoff" | "Both";
export type ShuttleStatus = "Pending" | "Approved" | "Rejected" | "Cancelled";

export interface ShuttleRegistration {
  registrationId: number;
  elderlyId: number;
  elderlyName: string;
  requestedByName: string;
  requestedByPhone: string | null;
  pickupAddress: string;
  direction: ShuttleDirection;
  hasWheelchair: boolean;
  needsBoardingAssistance: boolean;
  notes: string | null;
  status: ShuttleStatus;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export interface ShuttleToday {
  registrationId: number;
  elderlyId: number;
  elderlyName: string;
  pickupAddress: string;
  direction: ShuttleDirection;
  hasWheelchair: boolean;
  needsBoardingAssistance: boolean;
  notes: string | null;
  contactName: string | null;
  contactPhone: string | null;
  attendanceState: "NotArrived" | "Present" | "CheckedOut";
  pickupStatus: string | null;
  dropoffStatus: string | null;
}

export const DIRECTION_LABEL: Record<ShuttleDirection, string> = {
  Pickup: "Chỉ đón buổi sáng",
  Dropoff: "Chỉ trả buổi chiều",
  Both: "Đón sáng & trả chiều",
};

export const SHUTTLE_STATUS: Record<ShuttleStatus, { label: string; className: string }> = {
  Pending: { label: "Chờ duyệt", className: "bg-amber-50 text-amber-700" },
  Approved: { label: "Đã duyệt", className: "bg-teal-50 text-teal-700" },
  Rejected: { label: "Bị từ chối", className: "bg-rose-50 text-rose-700" },
  Cancelled: { label: "Đã hủy", className: "bg-slate-100 text-slate-600" },
};

/** Đăng ký đã duyệt có gồm chiều này không */
export const coversDirection = (d: ShuttleDirection, want: "Pickup" | "Dropoff") => d === "Both" || d === want;

const shuttleService = {
  async mine(): Promise<ApiResponse<ShuttleRegistration[]>> {
    return (await api.get("/api/family/shuttle")).data;
  },
  async register(input: { elderlyId: number; pickupAddress: string; direction: ShuttleDirection; hasWheelchair: boolean; needsBoardingAssistance: boolean; notes?: string }): Promise<ApiResponse<ShuttleRegistration>> {
    return (await api.post("/api/family/shuttle", input)).data;
  },
  async cancel(id: number): Promise<ApiResponse<ShuttleRegistration>> {
    return (await api.post(`/api/family/shuttle/${id}/cancel`)).data;
  },
  async list(status?: ShuttleStatus): Promise<ApiResponse<ShuttleRegistration[]>> {
    return (await api.get("/api/center/shuttle", { params: { status } })).data;
  },
  async review(id: number, approve: boolean, note?: string): Promise<ApiResponse<ShuttleRegistration>> {
    return (await api.post(`/api/center/shuttle/${id}/review`, { approve, note })).data;
  },
  async today(): Promise<ApiResponse<ShuttleToday[]>> {
    return (await api.get("/api/attendance/shuttle-today")).data;
  },
};

export default shuttleService;
