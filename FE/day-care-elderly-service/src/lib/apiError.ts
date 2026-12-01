/**
 * Lấy thông báo lỗi dễ hiểu từ lỗi axios.
 * BE trả { success:false, message, errors: string[] }; vẫn đọc được dạng ProblemDetails cũ (errors là object).
 */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const e = err as { code?: string; response?: { status?: number; data?: any } };
  const data = e?.response?.data;
  const raw = data?.errors;
  const list: string[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? (Object.values(raw).flat() as string[])
      : [];
  const details = list.filter((x) => typeof x === "string" && x.trim());
  if (details.length) return details.join(" ");
  if (typeof data?.message === "string" && data.message.trim()) return data.message;
  if (!e?.response) return "Không kết nối được máy chủ. Vui lòng thử lại sau ít phút.";
  return fallback;
}
