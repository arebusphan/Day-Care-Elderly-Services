using System.ComponentModel.DataAnnotations;
using DayCareElderlyService.BLL.Common;

namespace DayCareElderlyService.BLL.DTOs.Attendance;

public class CheckInRequestDto
{
    [Required(ErrorMessage = "Vui lòng chọn người cao tuổi.")]
    [Range(1, int.MaxValue, ErrorMessage = "Mã người cao tuổi không hợp lệ.")]
    public int ElderlyId { get; set; }

}

public class CheckInResponseDto
{
    public int AttendanceId { get; set; }
    public int ElderlyId { get; set; }
    public DateOnly AttendanceDate { get; set; }
    public DateTime CheckInAt { get; set; }
    public string Status { get; set; } = "Present";
}

public class CheckOutRequestDto
{
    [Required(ErrorMessage = "Vui lòng chọn người cao tuổi.")]
    [Range(1, int.MaxValue, ErrorMessage = "Mã người cao tuổi không hợp lệ.")]
    public int ElderlyId { get; set; }

    /// <summary>BR-30: người đón trong danh sách được ủy quyền</summary>
    public int? PickupPersonId { get; set; }

    /// <summary>4 số cuối CCCD người đón đưa ra để đối chiếu</summary>
    [RegularExpression(@"^\d{4}$", ErrorMessage = "Nhập đúng 4 số cuối CCCD.")]
    public string? IdCardLast4 { get; set; }

    /// <summary>Ngoại lệ: giao cho người không trong danh sách (bắt buộc ghi lý do, cảnh báo gia đình + quản lý)</summary>
    [StringLength(300)]
    public string? OverrideReason { get; set; }

    /// <summary>BR-HO-01: giao cụ cho xe đưa đón của trung tâm (không đối chiếu người đón; gia đình xác nhận khi cụ về đến nhà)</summary>
    public bool ToShuttle { get; set; }

}

public class CheckOutResponseDto
{
    public int AttendanceId { get; set; }
    public int ElderlyId { get; set; }
    public DateOnly AttendanceDate { get; set; }
    public DateTime CheckInAt { get; set; }
    public DateTime CheckOutAt { get; set; }
    public string Status { get; set; } = "CheckedOut";
}

public class AttendanceListItemDto
{
    public int AttendanceId { get; set; }
    public int ElderlyId { get; set; }
    public string ElderlyName { get; set; } = string.Empty;
    public DateOnly AttendanceDate { get; set; }
    public DateTime? CheckInAt { get; set; }
    public DateTime? CheckOutAt { get; set; }
    public string Status { get; set; } = string.Empty;
    public int? CheckedInBy { get; set; }
    public int? CheckedOutBy { get; set; }
    public int? RegistrationId { get; set; }

    // Gia đình xác nhận đã về nhà (chỉ áp dụng khi checkout theo xe đưa đón)
    public bool IsDropoffConfirmationRequired { get; set; }
    public string? DropoffConfirmStatus { get; set; }
    public DateTime? DropoffConfirmDeadline { get; set; }
    public DateTime? DropoffConfirmedAt { get; set; }
}

public class CorrectAttendanceRequestDto
{
    public DateTime? CheckInAt { get; set; }
    public DateTime? CheckOutAt { get; set; }
    public bool ClearCheckOut { get; set; }
}

public class AttendanceDetailDto
{
    public int AttendanceId { get; set; }
    public int ElderlyId { get; set; }
    public string ElderlyName { get; set; } = string.Empty;
    public int? RegistrationId { get; set; }
    public DateOnly AttendanceDate { get; set; }
    public string Status { get; set; } = string.Empty;
    public DateTime? CheckInAt { get; set; }
    public DateTime? CheckOutAt { get; set; }
    public TimeOnly? CheckInTime { get; set; }
    public TimeOnly? CheckOutTime { get; set; }
    public int? CheckedInBy { get; set; }
    public int? CheckedOutBy { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public int? UpdatedBy { get; set; }
    public string? CorrectionReason { get; set; }

    public bool IsDropoffConfirmationRequired { get; set; }
    public string? DropoffConfirmStatus { get; set; }
    public DateTime? DropoffConfirmDeadline { get; set; }
    public DateTime? DropoffConfirmedAt { get; set; }
}

public class AttendanceActionResult<T>
{
    public int StatusCode { get; init; }
    public ApiResponse<T> Body { get; init; } = null!;
}

public class ConfirmDropoffRequestDto
{
    // Lưu giữ để mở rộng "báo sai" sau này nếu cần.
    public bool Agree { get; set; } = true;
}
