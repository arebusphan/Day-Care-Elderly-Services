/**
 * Bấm vào bất kỳ chỗ nào của ô chọn ngày/giờ gốc (<input type="date|datetime-local|time|month">)
 * là mở lịch luôn, không cần tìm biểu tượng nhỏ ở cuối ô. Gắn một lần cho cả app.
 */
const PICKER_TYPES = new Set(["date", "datetime-local", "time", "month", "week"]);

export function enableDatePickerOnClick(): void {
  document.addEventListener("click", (event) => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement) || !PICKER_TYPES.has(el.type)) return;
    if (el.disabled || el.readOnly || typeof el.showPicker !== "function") return;
    try {
      el.showPicker();
    } catch {
      // Trình duyệt chặn (ví dụ không phải thao tác của người dùng) → giữ cách nhập bằng bàn phím
    }
  });
}
