namespace DayCareElderlyService.BLL.Common;

/// <summary>
/// Mã lỗi dùng chung. Service chỉ cần nói "lỗi gì" (ErrorCode);
/// controller (ApiControllerBase) đổi mã này thành mã HTTP, Web client đọc <c>message</c> để báo người dùng.
/// </summary>
public static class ErrorCodes
{
    public const string Validation = "VALIDATION_ERROR";       // 400: dữ liệu nhập sai
    public const string BusinessRule = "BUSINESS_RULE";        // 400: vi phạm quy tắc nghiệp vụ (mặc định)
    public const string Unauthorized = "UNAUTHORIZED";         // 401: chưa đăng nhập / hết phiên
    public const string AccessDenied = "ACCESS_DENIED";        // 403: không có quyền
    public const string NotFound = "NOT_FOUND";                // 404: không tìm thấy
    public const string Conflict = "CONFLICT";                 // 409: xung đột trạng thái
    public const string Internal = "INTERNAL_ERROR";           // 500: lỗi hệ thống
    public const string Unavailable = "SERVICE_UNAVAILABLE";   // 503: dịch vụ ngoài (PayOS, Cloudinary...) không phản hồi
}
