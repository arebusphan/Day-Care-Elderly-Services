namespace DayCareElderlyService.BLL.DTOs.CareLog;

/// <summary>1 hoạt động trong lịch hôm nay, gộp các cụ cùng giờ / tên / loại</summary>
public class TodayActivityDto
{
    public string StartTime { get; set; } = string.Empty;
    public string EndTime { get; set; } = string.Empty;
    public string ActivityName { get; set; } = string.Empty;
    public string CareType { get; set; } = string.Empty;
    public List<TodayActivityElderlyDto> Elderly { get; set; } = new();
}

public class TodayActivityElderlyDto
{
    public int ElderlyId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string? Allergies { get; set; }
    public int PackageActivityId { get; set; }
    public string Status { get; set; } = string.Empty;
    public bool CheckedIn { get; set; }
    public bool IsClosed { get; set; }
    public DateTime? RecordedAt { get; set; }
    public string? Note { get; set; }
}
