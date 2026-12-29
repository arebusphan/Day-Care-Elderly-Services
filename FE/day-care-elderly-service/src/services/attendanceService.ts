import api from "./api";

export interface AttendanceItem {
  attendanceId: number;
  elderlyId: number;
  elderlyName: string;
  attendanceDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: string;
  isCheckInConfirmed: boolean;
  isCheckOutConfirmed: boolean;
  hasApprovedShuttle: boolean;
  isDropoffConfirmationRequired: boolean;
  dropoffConfirmStatus: "Pending" | "Confirmed" | "AutoConfirmed" | null;
  dropoffConfirmDeadline: string | null;
  dropoffConfirmedAt: string | null;
}

export type AttendanceDetail = AttendanceItem & { pickupVerificationNote?: string | null };

export interface PickupPerson {
  pickupPersonId: number;
  elderlyId: number;
  fullName: string;
  relationship: string | null;
  phoneNumber: string;
  idCardLast4: string;
}

export const DROPOFF_STATUS: Record<string, { label: string; className: string }> = {
  Pending: { label: "Chờ xác nhận về nhà", className: "bg-amber-50 text-amber-700" },
  Confirmed: { label: "Gia đình đã xác nhận về nhà", className: "bg-teal-50 text-teal-700" },
  AutoConfirmed: { label: "Tự xác nhận về nhà (sau 21:00)", className: "bg-slate-100 text-slate-600" },
};

/** Alias tương thích màn CenterShuttleView cũ */
export type HandoverConfirmStatus = "Pending" | "Confirmed" | "AutoConfirmed" | "Disputed";
export const HANDOVER_STATUS: Record<HandoverConfirmStatus, { label: string; className: string }> = {
  Pending: DROPOFF_STATUS.Pending,
  Confirmed: DROPOFF_STATUS.Confirmed,
  AutoConfirmed: DROPOFF_STATUS.AutoConfirmed,
  Disputed: { label: "Gia đình báo sai", className: "bg-rose-50 text-rose-700" },
};

interface ApiResponse<T> { success: boolean; message?: string; data: T }

const attendanceService = {
  async getByDate(date: string) {
    const response = await api.get<ApiResponse<AttendanceItem[]>>("/api/attendance", { params: { date } });
    return response.data.data ?? [];
  },
  async getPresentToday() {
    const response = await api.get<ApiResponse<AttendanceItem[]>>("/api/attendance/present-today");
    return response.data.data ?? [];
  },
  async checkIn(elderlyId: number) {
    const response = await api.post<ApiResponse<unknown>>("/api/attendance/check-in", { elderlyId });
    return response.data;
  },
  async markAbsent(elderlyId: number) {
    const response = await api.post<ApiResponse<unknown>>("/api/attendance/mark-absent", { elderlyId });
    return response.data;
  },
  async undo(elderlyId: number) {
    const response = await api.post<ApiResponse<unknown>>("/api/attendance/undo", { elderlyId });
    return response.data;
  },
  async confirmCheckIn() {
    const response = await api.post<ApiResponse<{ confirmedCount: number }>>("/api/attendance/confirm-check-in");
    return response.data;
  },
  /** Mở lại điểm danh đã chốt (chưa checkout) để sửa rồi chốt sổ lại */
  async reopenCheckIn() {
    const response = await api.post<ApiResponse<{ confirmedCount: number }>>("/api/attendance/reopen-check-in");
    return response.data;
  },
  /** Checkout thường hoặc checkout xe đưa đón (toShuttle). */
  async checkOut(elderlyId: number, toShuttle = false, pickup?: { pickupPersonId: number; confirmedPickupInPerson: true } | { pickupPersonId: number; idCardLast4: string } | { confirmedByPhone: true; phoneConfirmedPickupName: string; phoneConfirmedContactPhone: string }) {
    const response = await api.post<ApiResponse<unknown>>("/api/attendance/check-out", { elderlyId, toShuttle, ...pickup });
    return response.data;
  },
  async confirmCheckOut() {
    const response = await api.post<ApiResponse<{ confirmedCount: number }>>("/api/attendance/confirm-check-out");
    return response.data;
  },
  /** Mở lại checkout đã chốt để sửa rồi chốt sổ lại */
  async reopenCheckOut() {
    const response = await api.post<ApiResponse<{ confirmedCount: number }>>("/api/attendance/reopen-check-out");
    return response.data;
  },
  async correct(attendanceId: number, body: {
    status?: string;
    checkInAt?: string;
    checkOutAt?: string;
    clearCheckOut?: boolean;
  }) {
    const response = await api.patch<ApiResponse<AttendanceItem>>(`/api/attendance/${attendanceId}`, body);
    return response.data;
  },
  async getPickupPersons(elderlyId: number) {
    const response = await api.get<ApiResponse<PickupPerson[]>>(`/api/attendance/elderly/${elderlyId}/pickup-persons`);
    return response.data.data ?? [];
  },
  async getHistory(elderlyId: number) {
    const response = await api.get<ApiResponse<AttendanceItem[]>>(`/api/attendance/elderly/${elderlyId}/history`);
    return response.data.data ?? [];
  },
  async getDetail(attendanceId: number) {
    const response = await api.get<ApiResponse<AttendanceDetail>>(`/api/attendance/${attendanceId}`);
    return response.data.data;
  },
  async confirmDropoff(attendanceId: number, agree: boolean) {
    const response = await api.post<ApiResponse<AttendanceDetail>>(`/api/attendance/${attendanceId}/dropoff-confirm`, { agree });
    return response.data;
  },
  /** Gia đình checkout NCT đi xe đưa đón khi cụ đã về nhà */
  async familyShuttleCheckOut(elderlyId: number) {
    const response = await api.post<ApiResponse<unknown>>("/api/attendance/family-shuttle-check-out", { elderlyId, toShuttle: true });
    return response.data;
  },
};

export default attendanceService;
