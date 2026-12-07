import api from "./api";

export interface AttendanceItem {
  attendanceId: number;
  elderlyId: number;
  elderlyName: string;
  attendanceDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  isDropoffConfirmationRequired: boolean;
  dropoffConfirmStatus: "Pending" | "Confirmed" | "AutoConfirmed" | null;
  dropoffConfirmDeadline: string | null;
  dropoffConfirmedAt: string | null;
  status: string;
}

export type AttendanceDetail = AttendanceItem;

export interface PickupPerson {
  pickupPersonId: number;
  elderlyId: number;
  fullName: string;
  relationship: string | null;
  phoneNumber: string;
  idCardLast4: string;
}

/** BR-HO: bàn giao cụ tại nhà khi đi xe đưa đón của trung tâm */
export type HandoverDirection = "Pickup" | "Dropoff";
export type HandoverConfirmStatus = "Pending" | "Confirmed" | "AutoConfirmed" | "Disputed";

export interface HomeHandover {
  handoverId: number;
  elderlyId: number;
  elderlyName: string;
  handoverDate: string;
  direction: HandoverDirection;
  handedAt: string;
  handledBy: number;
  handledByName: string;
  notes: string | null;
  confirmStatus: HandoverConfirmStatus;
  confirmDeadline: string;
  confirmedAt: string | null;
  confirmedByName: string | null;
  disputeReason: string | null;
}

export const HANDOVER_DIRECTION_LABEL: Record<HandoverDirection, string> = {
  Pickup: "Đón tại nhà",
  Dropoff: "Trả về nhà",
};

export const HANDOVER_STATUS: Record<HandoverConfirmStatus, { label: string; className: string }> = {
  Pending: { label: "Chờ gia đình xác nhận", className: "bg-amber-50 text-amber-700" },
  Confirmed: { label: "Gia đình đã xác nhận", className: "bg-teal-50 text-teal-700" },
  AutoConfirmed: { label: "Tự xác nhận (quá hạn)", className: "bg-slate-100 text-slate-600" },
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
  /** BR-30: kèm người đón + 4 số cuối CCCD; overrideReason khi giao cho người ngoài danh sách; toShuttle khi giao cho xe đưa đón (BR-HO-01) */
  async checkOut(elderlyId: number, pickup?: { pickupPersonId?: number; idCardLast4?: string; overrideReason?: string; toShuttle?: boolean }) {
    const response = await api.post<ApiResponse<unknown>>("/api/attendance/check-out", { elderlyId, ...pickup });
    return response.data;
  },
  /** Staff phụ trách nhóm: sửa giờ check-in/out (bắt buộc lý do) */
  async correct(attendanceId: number, body: {
    checkInAt: string;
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
  /** Nhân viên / Quản lý: các lượt bàn giao tại nhà trong ngày */
  async getHomeHandovers(date?: string) {
    const response = await api.get<ApiResponse<HomeHandover[]>>("/api/attendance/home-handovers", { params: { date } });
    return response.data.data ?? [];
  },
  /** Nhân viên: đã đón cụ tại nhà / đã trả cụ về nhà */
  async createHomeHandover(elderlyId: number, direction: HandoverDirection, notes?: string) {
    const response = await api.post<ApiResponse<HomeHandover>>("/api/attendance/home-handovers", { elderlyId, direction, notes });
    return response.data;
  },
  /** Gia đình: các lượt bàn giao của cụ nhà mình */
  async getMyHomeHandovers(date?: string) {
    const response = await api.get<ApiResponse<HomeHandover[]>>("/api/family/home-handovers", { params: { date } });
    return response.data.data ?? [];
  },
  /** Gia đình: xác nhận (agree) hoặc báo sai (kèm lý do) */
  async confirmHomeHandover(handoverId: number, agree: boolean, reason?: string) {
    const response = await api.post<ApiResponse<HomeHandover>>(`/api/family/home-handovers/${handoverId}/confirm`, { agree, reason });
    return response.data;
  },
  /** Gia đình: xác nhận đã nhận cụ về nhà (checkout theo SHUTTLE approved) */
  async confirmDropoff(attendanceId: number, agree: boolean) {
    const response = await api.post<ApiResponse<AttendanceDetail>>(`/api/attendance/${attendanceId}/dropoff-confirm`, { agree });
    return response.data;
  },
};

export default attendanceService;
