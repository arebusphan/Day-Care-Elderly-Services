namespace DayCareElderlyService.Models.Entities;

/// <summary>
/// Gia đình đăng ký dịch vụ đưa đón của trung tâm cho cụ (bản gọn, chưa tính phí).
/// Quản lý duyệt / từ chối. Mỗi cụ tối đa 1 đăng ký đang chờ hoặc đã duyệt.
/// Cụ có đăng ký đã duyệt → nhân viên ghi "đã đón tại nhà / đã trả về nhà" (HomeHandover) để gia đình xác nhận.
/// </summary>
public class ShuttleRegistration
{
    public int RegistrationId { get; set; }
    public int ElderlyId { get; set; }
    /// <summary>UserId người nhà đăng ký</summary>
    public int RequestedBy { get; set; }
    public string PickupAddress { get; set; } = null!;
    /// <summary>"Pickup" (chỉ đón sáng) | "Dropoff" (chỉ trả chiều) | "Both"</summary>
    public string Direction { get; set; } = "Both";
    public bool HasWheelchair { get; set; }
    public bool NeedsBoardingAssistance { get; set; }
    public string? Notes { get; set; }
    /// <summary>"Pending" | "Approved" | "Rejected" | "Cancelled"</summary>
    public string Status { get; set; } = "Pending";
    public int? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? ReviewNote { get; set; }
    public DateTime CreatedAt { get; set; }

    public virtual ElderlyMember Elderly { get; set; } = null!;
    public virtual User RequestedByNavigation { get; set; } = null!;
    public virtual User? ReviewedByNavigation { get; set; }
}
