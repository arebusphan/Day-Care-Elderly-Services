// API cho các chức năng thêm vào mobile cho đủ như web (cùng endpoint với FE web)
import { api, today } from "./api";
import type { Attendance } from "./types";
import type {
  AddService, FamilyAddServiceRegistration, FamilyPackageRegistration,
  CallInfo, CancellationQuote, CancellationResult, HandoverDirection, HomeHandover, MedicalSupply, PagedResult,
  PayOSResult, PayOSStatus, ScheduleWeek, ShuttleDirection, ShuttleRegistration, ShuttleToday,
} from "./types3";

type PickedFile = { uri: string; fileName?: string | null; mimeType?: string | null; file?: File };

export const staffExtraApi = {
  /** Cụ đang có mặt ở trung tâm (đã check-in, chưa check-out) */
  presentToday: () => api.get<Attendance[]>("/api/attendance/present-today"),
  /** Cụ có đăng ký đưa đón đã duyệt hôm nay */
  shuttleToday: () => api.get<ShuttleToday[]>("/api/attendance/shuttle-today"),
  handovers: () => api.get<HomeHandover[]>("/api/attendance/home-handovers", { date: today() }),
  /** Đã đón cụ tại nhà / đã trả cụ về nhà → gia đình nhận thông báo để xác nhận */
  createHandover: (elderlyId: number, direction: HandoverDirection, notes?: string) =>
    api.post<HomeHandover>("/api/attendance/home-handovers", { elderlyId, direction, notes }),
  /** Trả cụ cho xe đưa đón của trung tâm (BR-HO-01) */
  checkOutToShuttle: (elderlyId: number) => api.post<unknown>("/api/attendance/check-out", { elderlyId, toShuttle: true }),

  week: (elderlyId: number) => api.get<ScheduleWeek>(`/api/staff/care-logs/${elderlyId}/schedule/week`, { date: today() }),
  /** 1 video ngắn cho mục care log (≤ 60 giây, ≤ 50MB) */
  uploadVideo: (careLogId: number, video: PickedFile) => api.upload<unknown>(`/api/staff/care-logs/entries/${careLogId}/videos`, "file", [video]),
  /** Xoá ảnh hoặc video của mục care log */
  deleteMedia: (photoId: number, reason: string) => api.del<unknown>(`/api/staff/care-logs/photos/${photoId}?reason=${encodeURIComponent(reason)}`),

  supplies: (params: { search?: string; isLowStock?: boolean; pageNumber?: number; pageSize?: number }) =>
    api.get<PagedResult<MedicalSupply>>("/api/medical-supplies", { isActive: true, pageSize: 50, ...params }),
  /** Nhập (+) / xuất (−) kho */
  adjustStock: (id: number, adjustmentQuantity: number, notes?: string) =>
    api.patch<MedicalSupply>(`/api/medical-supplies/${id}/stock`, { adjustmentQuantity, notes }),
};

export const familyExtraApi = {
  handovers: (date?: string) => api.get<HomeHandover[]>("/api/family/home-handovers", { date }),
  /** Đồng ý, hoặc báo sai kèm lý do */
  confirmHandover: (handoverId: number, agree: boolean, reason?: string) =>
    api.post<HomeHandover>(`/api/family/home-handovers/${handoverId}/confirm`, { agree, reason }),

  shuttle: () => api.get<ShuttleRegistration[]>("/api/family/shuttle"),
  registerShuttle: (body: { elderlyId: number; pickupAddress: string; direction: ShuttleDirection; hasWheelchair: boolean; needsBoardingAssistance: boolean; notes?: string }) =>
    api.post<ShuttleRegistration>("/api/family/shuttle", body),
  cancelShuttle: (id: number) => api.post<ShuttleRegistration>(`/api/family/shuttle/${id}/cancel`),

  /** Tạo link thanh toán PayOS (cùng dữ liệu với đăng ký gói) */
  createPayOS: (body: Record<string, unknown>) => api.post<PayOSResult>("/api/family/packages/payos/create", body),
  payOSStatus: (orderCode: number) => api.get<PayOSStatus>(`/api/family/packages/payos/status/${orderCode}`),
  cancelPayOS: (orderCode: number) => api.post<boolean>(`/api/family/packages/payos/cancel/${orderCode}`),

  /** Dịch vụ bổ sung: danh mục, yêu cầu cho người thân, hủy yêu cầu (cùng endpoint với web) */
  addServices: () => api.get<AddService[]>("/api/add-services"),
  myPackages: () => api.get<FamilyPackageRegistration[]>("/api/family/services"),
  addServiceRegistrations: () => api.get<FamilyAddServiceRegistration[]>("/api/family/add-service-registrations"),
  requestAddService: (body: { serviceCode: string; elderlyId: number; requestNote?: string }) => api.post<FamilyAddServiceRegistration>("/api/family/add-service-registrations", body),
  cancelAddService: (id: number) => api.post<FamilyAddServiceRegistration>(`/api/family/add-service-registrations/${id}/cancel`),

  cancellationQuote: (registrationId: number) => api.get<CancellationQuote>(`/api/family/billing/registrations/${registrationId}/cancellation-quote`),
  cancelRegistration: (registrationId: number, body: { reason?: string; refundBankName?: string; refundAccountName?: string; refundAccountNumber?: string }) =>
    api.post<CancellationResult>(`/api/family/billing/registrations/${registrationId}/cancel`, { reason: "", ...body }),
};

export const callApi = {
  info: (conversationId: number) => api.get<CallInfo>(`/api/messages/conversations/${conversationId}/call-info`),
};
