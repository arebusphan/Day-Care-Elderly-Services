namespace DayCareElderlyService.Models.Entities;

/// <summary>
/// Bàn giao cụ tại nhà khi đi xe đưa đón của trung tâm (BR-HO).
/// Sáng: nhân viên đón cụ ở nhà (Pickup). Chiều: nhân viên trả cụ về nhà (Dropoff).
/// Gia đình xác nhận đã giao / đã nhận cụ; quá hạn không phản hồi thì hệ thống tự xác nhận.
/// </summary>
public class HomeHandover
{
    public int HandoverId { get; set; }
    public int ElderlyId { get; set; }
    public DateOnly HandoverDate { get; set; }
    /// <summary>"Pickup" (đón tại nhà) | "Dropoff" (trả tại nhà)</summary>
    public string Direction { get; set; } = null!;
    /// <summary>Lúc nhân viên bấm đã đón / đã trả</summary>
    public DateTime HandedAt { get; set; }
    /// <summary>Nhân viên thực hiện (sau này: tài xế của chuyến xe)</summary>
    public int HandledBy { get; set; }
    public string? Notes { get; set; }
    /// <summary>"Pending" | "Confirmed" | "AutoConfirmed" | "Disputed"</summary>
    public string ConfirmStatus { get; set; } = "Pending";
    /// <summary>Hết hạn này mà gia đình chưa phản hồi thì tự xác nhận</summary>
    public DateTime ConfirmDeadline { get; set; }
    public DateTime? ConfirmedAt { get; set; }
    /// <summary>UserId người nhà đã xác nhận / báo sai (null nếu tự xác nhận)</summary>
    public int? ConfirmedBy { get; set; }
    public string? DisputeReason { get; set; }
    public DateTime CreatedAt { get; set; }

    public virtual ElderlyMember Elderly { get; set; } = null!;
    public virtual User HandledByNavigation { get; set; } = null!;
    public virtual User? ConfirmedByNavigation { get; set; }
}
