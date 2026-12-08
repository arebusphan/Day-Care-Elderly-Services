// Nhãn tiếng Việt dùng chung cho các giá trị hệ thống (BE trả về tiếng Anh).

export const SYSTEM_ROLE_LABEL: Record<string, string> = {
  Admin: "Quản trị viên",
  Center: "Quản lý trung tâm",
  CenterManager: "Quản lý trung tâm",
  Staff: "Nhân viên chăm sóc",
  FamilyMember: "Người thân",
};

export const roleLabel = (role?: string | null) =>
  role ? SYSTEM_ROLE_LABEL[role] ?? role : "";

export const ATTENDANCE_STATUS_LABEL: Record<string, string> = {
  Present: "Có mặt",
  Absent: "Vắng",
  Late: "Đến muộn",
  CheckedIn: "Đã đến",
  CheckedOut: "Đã về",
  NotArrived: "Chưa đến",
  Pending: "Chờ xác nhận",
  Excused: "Nghỉ có phép",
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  PayOS: "PayOS (chuyển khoản QR)",
  payOS: "PayOS (chuyển khoản QR)",
  BankTransfer: "Chuyển khoản",
  Cash: "Tiền mặt",
  VNPay: "VNPay",
  MoMo: "MoMo",
};

export const label = (map: Record<string, string>, value?: string | null) =>
  value ? map[value] ?? value : "";

export const GROUP_TYPE_LABEL: Record<string, string> = {
  Normal: "Bình thường",
  Support: "Cần hỗ trợ",
};

export const PLAN_ATTENDANCE_LABEL: Record<string, string> = {
  Expected: "Sẽ đến",
  Absent: "Nghỉ",
  NotConfirmed: "Chưa xác nhận",
};

export const STAFF_AVAILABILITY_LABEL: Record<string, string> = {
  Working: "Đi làm",
  Off: "Nghỉ ca",
  Leave: "Nghỉ phép",
};
