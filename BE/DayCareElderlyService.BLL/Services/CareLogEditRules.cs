using DayCareElderlyService.BLL.Common;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// Quy tắc staff tự sửa mục care log (nội dung, ảnh, video): chỉ mục do chính mình ghi, phải nêu lý do.
/// Đính kèm ảnh ngay sau khi tạo mục (kể cả thử lại khi tải lỗi) không tính là sửa.
/// </summary>
public static class CareLogEditRules
{
    public const int MaxReasonLength = 500;

    /// <summary>Sau khi tạo mục, trong khoảng này được đính kèm ảnh / video mà chưa cần lý do.</summary>
    public static readonly TimeSpan AttachGrace = TimeSpan.FromMinutes(10);

    public static bool IsEditableType(string careType) =>
        CareLogTypes.Manual.Contains(careType) || careType == CareLogTypes.Skip;

    public static string? CheckReason(string? reason)
    {
        if (string.IsNullOrWhiteSpace(reason)) return "Vui lòng nhập lý do chỉnh sửa.";
        return reason.Trim().Length > MaxReasonLength ? $"Lý do tối đa {MaxReasonLength} ký tự." : null;
    }

    public static string? CheckAttach(int userId, int authorId, string careType, DateTime recordedAt, DateTime now, string? reason)
    {
        if (userId != authorId) return "Chỉ đổi được ảnh / video của mục do chính bạn ghi.";
        if (string.IsNullOrWhiteSpace(reason) && now - recordedAt <= AttachGrace) return null;
        if (!IsEditableType(careType)) return "Không sửa được mục chỉ số, thuốc hoặc xác nhận / chốt ngày.";
        return CheckReason(reason);
    }

    public static string? CheckRemove(int userId, int authorId, string careType, string? reason)
    {
        if (userId != authorId) return "Chỉ đổi được ảnh / video của mục do chính bạn ghi.";
        if (!IsEditableType(careType)) return "Không sửa được mục chỉ số, thuốc hoặc xác nhận / chốt ngày.";
        return CheckReason(reason);
    }
}
