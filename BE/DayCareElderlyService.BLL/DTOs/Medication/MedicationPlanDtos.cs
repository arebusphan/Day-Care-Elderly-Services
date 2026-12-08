using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.DTOs.Medication;

public class MedicationPlanDto
{
    public int MedicationPlanId { get; set; }
    public int ElderlyId { get; set; }
    public string ElderlyName { get; set; } = string.Empty;
    public string MedicationName { get; set; } = string.Empty;
    public string Dosage { get; set; } = string.Empty;
    public string? Instructions { get; set; }
    /// <summary>Suy ra từ MedicationRecords đã tạo (không lưu trên plan).</summary>
    public List<string> ScheduleTimes { get; set; } = new();
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
    public int PendingDoseCount { get; set; }
    /// <summary>Ảnh hộp/nhãn thuốc (Cloudinary), optional.</summary>
    public string? ImageUrl { get; set; }
}

/// <summary>
/// Tạo kế hoạch thuốc cho hôm nay: tên, liều, hướng dẫn, giờ uống.
/// BE tự gán StartDate/EndDate = hôm nay và sinh liều 1 ngày.
/// </summary>
public class CreateMedicationPlanDto
{
    [Required(ErrorMessage = "Vui lòng nhập tên thuốc.")]
    [StringLength(200, ErrorMessage = "Tên thuốc tối đa 200 ký tự.")]
    public string MedicationName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập liều dùng.")]
    [StringLength(100, ErrorMessage = "Liều dùng tối đa 100 ký tự.")]
    public string Dosage { get; set; } = string.Empty;

    [StringLength(1000, ErrorMessage = "Hướng dẫn tối đa 1000 ký tự.")]
    public string? Instructions { get; set; }

    /// <summary>Giờ HH:mm — dùng sinh MedicationRecords.ScheduledAt cho hôm nay.</summary>
    [Required(ErrorMessage = "Vui lòng nhập ít nhất một giờ uống.")]
    [MinLength(1, ErrorMessage = "Vui lòng nhập ít nhất một giờ uống.")]
    public List<string> ScheduleTimes { get; set; } = new();
}

/// <summary>Cập nhật nội dung kế hoạch; đổi giờ → sinh lại liều Pending hôm nay.</summary>
public class UpdateMedicationPlanDto
{
    [Required(ErrorMessage = "Vui lòng nhập tên thuốc.")]
    [StringLength(200, ErrorMessage = "Tên thuốc tối đa 200 ký tự.")]
    public string MedicationName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập liều dùng.")]
    [StringLength(100, ErrorMessage = "Liều dùng tối đa 100 ký tự.")]
    public string Dosage { get; set; } = string.Empty;

    [StringLength(1000, ErrorMessage = "Hướng dẫn tối đa 1000 ký tự.")]
    public string? Instructions { get; set; }

    /// <summary>Optional: nếu gửi thì sinh lại liều Pending hôm nay theo giờ này.</summary>
    public List<string>? ScheduleTimes { get; set; }
}

public class GenerateDosesDto
{
    [Required(ErrorMessage = "Vui lòng nhập ít nhất một giờ uống.")]
    [MinLength(1, ErrorMessage = "Vui lòng nhập ít nhất một giờ uống.")]
    public List<string> ScheduleTimes { get; set; } = new();

    public DateOnly? From { get; set; }

    public DateOnly? To { get; set; }
}

public class GenerateDosesResultDto
{
    public int MedicationPlanId { get; set; }
    public DateOnly From { get; set; }
    public DateOnly To { get; set; }
    public List<string> ScheduleTimes { get; set; } = new();
    public int CreatedCount { get; set; }
    public int SkippedExistingCount { get; set; }
}

/// <summary>Lọc lịch sử cho uống trên MedicationRecords (không bảng mới).</summary>
public class DoseHistoryFilterDto
{
    public int? ElderlyId { get; set; }
    public DateOnly? From { get; set; }
    public DateOnly? To { get; set; }
    /// <summary>Pending | Given | Refused | Missed</summary>
    public string? Status { get; set; }
    public int Take { get; set; } = 100;
}
