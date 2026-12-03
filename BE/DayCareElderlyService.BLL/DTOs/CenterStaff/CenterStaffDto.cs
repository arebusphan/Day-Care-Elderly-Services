using System;

namespace DayCareElderlyService.BLL.DTOs.CenterStaff;

public class CenterStaffDto
{
    public int UserId { get; set; }

    public string FullName { get; set; } = string.Empty;

    public string Email { get; set; } = string.Empty;

    public string? PhoneNumber { get; set; }

    public string? Position { get; set; }

    public string? Qualification { get; set; }

    public bool IsMedicalStaff { get; set; }

    public bool IsActive { get; set; }

    public DateTime CreatedAt { get; set; }

    /// <summary>
    /// Trạng thái ngày hôm nay: "Đi làm" hoặc "Nghỉ"
    /// </summary>
    public string TodayStatus { get; set; } = "Đi làm";

    /// <summary>
    /// Ghi chú nếu nghỉ hôm nay (ví dụ: Nghỉ phép, Chủ nhật...)
    /// </summary>
    public string? TodayNote { get; set; }
}

public class CenterStaffFilterDto
{
    public string? Search { get; set; }

    public bool? IsActive { get; set; }

    public int PageNumber { get; set; } = 1;

    public int PageSize { get; set; } = 10;
}
