/**
 * Kiểm tra dữ liệu tài khoản giống hệt BE (DTOs/Auth: RegisterRequestDto, LoginRequestDto, ChangePasswordDto)
 * để báo lỗi ngay trên form thay vì đợi máy chủ từ chối.
 */
export const PASSWORD_RULE_TEXT = "Tối thiểu 8 ký tự, gồm cả chữ và số.";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Gần với [Phone] của .NET: chỉ số, khoảng trắng, + - ( ) . và phải có ít nhất 1 chữ số
const PHONE_RE = /^\+?[0-9\s\-().]+$/;

export function emailError(email: string): string | null {
  const v = email.trim();
  if (!v) return "Email là bắt buộc.";
  if (v.length > 256 || !EMAIL_RE.test(v)) return "Email không đúng định dạng.";
  return null;
}

/** label: "Mật khẩu" hoặc "Mật khẩu mới" (theo câu báo lỗi của BE) */
export function passwordError(password: string, label = "Mật khẩu"): string | null {
  if (!password) return `${label} là bắt buộc.`;
  if (password.length < 8) return `${label} phải có ít nhất 8 ký tự.`;
  if (password.length > 100) return `${label} tối đa 100 ký tự.`;
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return `${label} phải có cả chữ và số.`;
  return null;
}

export function validateLogin(input: { email: string; password: string }): string[] {
  const errs: string[] = [];
  const e = emailError(input.email);
  if (e) errs.push(e);
  if (!input.password) errs.push("Mật khẩu là bắt buộc.");
  return errs;
}

export function validateRegister(input: {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
}): string[] {
  const errs: string[] = [];
  const name = input.fullName.trim();
  if (!name) errs.push("Họ và tên là bắt buộc.");
  else if (name.length > 150) errs.push("Họ và tên tối đa 150 ký tự.");
  const e = emailError(input.email);
  if (e) errs.push(e);
  const phone = input.phoneNumber.trim();
  if (phone && (phone.length > 20 || !PHONE_RE.test(phone) || !/[0-9]/.test(phone)))
    errs.push("Số điện thoại không đúng định dạng.");
  const p = passwordError(input.password);
  if (p) errs.push(p);
  if (input.password !== input.confirmPassword) errs.push("Xác nhận mật khẩu không khớp.");
  return errs;
}

export function validateChangePassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}): string[] {
  const errs: string[] = [];
  if (!input.currentPassword) errs.push("Mật khẩu hiện tại là bắt buộc.");
  const p = passwordError(input.newPassword, "Mật khẩu mới");
  if (p) errs.push(p);
  if (input.newPassword !== input.confirmNewPassword) errs.push("Xác nhận mật khẩu mới không khớp.");
  if (input.newPassword && input.newPassword === input.currentPassword)
    errs.push("Mật khẩu mới phải khác mật khẩu hiện tại.");
  return errs;
}
