// Kiểu dữ liệu cho các chức năng thêm cho đủ như web (giống FE web services/*.ts)

/** BR-HO: bàn giao cụ tại nhà khi đi xe đưa đón của trung tâm */
export type HandoverDirection = "Pickup" | "Dropoff";
export type HandoverConfirmStatus = "Pending" | "Confirmed" | "AutoConfirmed" | "Disputed";
export interface HomeHandover {
  handoverId: number; elderlyId: number; elderlyName: string; handoverDate: string; direction: HandoverDirection;
  handedAt: string; handledBy: number; handledByName: string; notes: string | null; confirmStatus: HandoverConfirmStatus;
  confirmDeadline: string; confirmedAt: string | null; confirmedByName: string | null; disputeReason: string | null;
}
export const handoverDirectionLabels: Record<HandoverDirection, string> = { Pickup: "Đón tại nhà", Dropoff: "Trả về nhà" };
export const handoverStatus: Record<HandoverConfirmStatus, [label: string, tone: "orange" | "teal" | "gray" | "red"]> = {
  Pending: ["Chờ gia đình xác nhận", "orange"], Confirmed: ["Gia đình đã xác nhận", "teal"],
  AutoConfirmed: ["Tự xác nhận (quá hạn)", "gray"], Disputed: ["Gia đình báo sai", "red"],
};

/** Dịch vụ đưa đón (BE: ShuttleController) */
export type ShuttleDirection = "Pickup" | "Dropoff" | "Both";
export type ShuttleStatus = "Pending" | "Approved" | "Rejected" | "Cancelled";
export interface ShuttleRegistration {
  registrationId: number; elderlyId: number; elderlyName: string; requestedByName: string; requestedByPhone: string | null;
  pickupAddress: string; direction: ShuttleDirection; hasWheelchair: boolean; needsBoardingAssistance: boolean; notes: string | null;
  status: ShuttleStatus; reviewedByName: string | null; reviewedAt: string | null; reviewNote: string | null; createdAt: string;
}
export interface ShuttleToday {
  registrationId: number; elderlyId: number; elderlyName: string; pickupAddress: string; direction: ShuttleDirection;
  hasWheelchair: boolean; needsBoardingAssistance: boolean; notes: string | null; contactName: string | null; contactPhone: string | null;
  attendanceState: "NotArrived" | "Present" | "CheckedOut"; pickupStatus: string | null; dropoffStatus: string | null;
}
export const shuttleDirectionLabels: Record<ShuttleDirection, string> = { Pickup: "Chỉ đón buổi sáng", Dropoff: "Chỉ trả buổi chiều", Both: "Đón sáng & trả chiều" };
export const shuttleStatus: Record<ShuttleStatus, [label: string, tone: "orange" | "teal" | "red" | "gray"]> = {
  Pending: ["Chờ duyệt", "orange"], Approved: ["Đã duyệt", "teal"], Rejected: ["Bị từ chối", "red"], Cancelled: ["Đã hủy", "gray"],
};
export const coversDirection = (d: ShuttleDirection, want: HandoverDirection) => d === "Both" || d === want;

/** Lịch hoạt động theo tuần của 1 cụ */
export interface ScheduleWeekItem { activityName: string; plannedSessions: number; doneSessions: number; skippedSessions: number; plannedMinutes: number; doneMinutes: number }
export interface ScheduleWeek { elderlyId: number; weekStart: string; weekEnd: string; packageName: string | null; activityMinutesDone: number; activityMinutesPlanned: number; items: ScheduleWeekItem[] }

/** Vật tư y tế */
export interface MedicalSupply {
  supplyId: number; supplyName: string; unit: string; minimumStock: number; quantityInStock: number;
  isActive: boolean; createdAt: string; unitPrice: number; expiryDate: string | null;
}
export interface PagedResult<T> { items: T[]; pageNumber: number; pageSize: number; totalItems: number; totalPages: number; hasPreviousPage: boolean; hasNextPage: boolean }
export const isLowStock = (s: Pick<MedicalSupply, "quantityInStock" | "minimumStock">) => s.quantityInStock <= s.minimumStock;

/** Thanh toán PayOS */
export interface PayOSResult {
  registrationId: number; registrationCode: string; paymentId: number; invoiceNo: string; invoiceVatNo: string; orderCode: number;
  amount: number; description: string; checkoutUrl: string; qrCode: string; paymentLinkId: string; bin: string; accountNumber: string; accountName: string;
}
export interface PayOSStatus { orderCode: number; status: "PENDING" | "PAID" | "CANCELLED" | "EXPIRED" | string; registrationCode: string; invoiceNo: string; totalAmount: number; paidAt?: string }

/** Dịch vụ bổ sung (GET /api/add-services) */
export interface AddService {
  addServiceId: number; code: string; serviceName: string; category: string; description: string; details: string[];
  targetAudience: string; priceNote: string; priceAmount: number; priceUnit: string;
}
/** Giống BE BillingService: dịch vụ tính theo ngày/lượt/suất thì nhân số buổi, còn lại tính 1 lần */
export const addOnQuantity = (sv: Pick<AddService, "priceUnit">, days: number) => ["mỗi ngày", "mỗi lượt", "mỗi suất"].includes(sv.priceUnit) ? Math.max(days, 1) : 1;
export interface FamilyPackageRegistration {
  registrationId: number; registrationCode: string; elderlyId: number; elderlyName: string; packageName: string; registrationType: string;
  startDate: string; endDate: string | null; totalAmount: number; status: string; createdAt: string;
}
export interface FamilyAddServiceRegistration {
  addServiceRegistrationId: number; serviceCode: string; serviceName: string; category: string; elderlyId: number; elderlyName: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled" | "Completed" | string; requestNote: string | null; centerNote: string | null; createdAt: string; reviewedAt: string | null;
}

/** Hủy gói đã đăng ký */
export interface CancellationQuote {
  registrationId: number; totalAmount: number; usedAmount: number; cancellationFeeAmount: number; refundAmount: number;
  nextServiceAt?: string; cancellationDeadline?: string; isLateCancellation: boolean; canCancel: boolean; refundStatus: string;
}
export interface CancellationResult extends CancellationQuote { message: string }

/** Gọi video qua Zalo (GET call-info) */
export interface CallInfo { name: string; role: string; phone: string | null; zaloUrl: string | null }
