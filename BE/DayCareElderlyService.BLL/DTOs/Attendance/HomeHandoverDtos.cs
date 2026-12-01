using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.DTOs.Attendance;

/// <summary>Nhân viên ghi nhận đã đón cụ tại nhà (Pickup) hoặc đã trả cụ về nhà (Dropoff)</summary>
public class CreateHomeHandoverDto
{
    [Required(ErrorMessage = "Vui lòng chọn người cao tuổi.")]
    [Range(1, int.MaxValue, ErrorMessage = "Mã người cao tuổi không hợp lệ.")]
    public int ElderlyId { get; set; }

    [Required(ErrorMessage = "Vui lòng chọn đón hoặc trả.")]
    [RegularExpression("^(Pickup|Dropoff)$", ErrorMessage = "Chỉ nhận Pickup (đón tại nhà) hoặc Dropoff (trả tại nhà).")]
    public string Direction { get; set; } = string.Empty;

    [StringLength(300)]
    public string? Notes { get; set; }
}

/// <summary>Gia đình xác nhận (Agree = true) hoặc báo sai (Agree = false, bắt buộc lý do)</summary>
public class ConfirmHomeHandoverDto
{
    public bool Agree { get; set; }

    [StringLength(500)]
    public string? Reason { get; set; }
}

public class HomeHandoverDto
{
    public int HandoverId { get; set; }
    public int ElderlyId { get; set; }
    public string ElderlyName { get; set; } = string.Empty;
    public DateOnly HandoverDate { get; set; }
    public string Direction { get; set; } = string.Empty;
    public DateTime HandedAt { get; set; }
    public int HandledBy { get; set; }
    public string HandledByName { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public string ConfirmStatus { get; set; } = string.Empty;
    public DateTime ConfirmDeadline { get; set; }
    public DateTime? ConfirmedAt { get; set; }
    public string? ConfirmedByName { get; set; }
    public string? DisputeReason { get; set; }
}
