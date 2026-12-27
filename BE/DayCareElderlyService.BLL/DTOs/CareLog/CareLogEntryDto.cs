using System.Text.Json;

namespace DayCareElderlyService.BLL.DTOs.CareLog;

/// <summary>
/// Một mục care log (1 dòng CareLogs)
/// </summary>
public class CareLogEntryDto
{
    public int CareLogId { get; set; }
    public int ElderlyId { get; set; }
    public string CareType { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public JsonElement? Data { get; set; }
    public bool IsInternal { get; set; }
    public int? PackageActivityId { get; set; }
    public DateTime RecordedAt { get; set; }
    public int StaffId { get; set; }
    public string StaffName { get; set; } = string.Empty;
    public string JobTitle { get; set; } = string.Empty;
    public List<CareLogPhotoDto> Photos { get; set; } = new();

    /// <summary>Lần sửa gần nhất (chỉ trả cho staff, gia đình không nhận)</summary>
    public DateTime? EditedAt { get; set; }
    public string? EditReason { get; set; }
}
