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
    public DateTime? CheckInAt { get; set; }
    public string Status { get; set; } = "Present";
    public bool IsCheckInConfirmed { get; set; }
}

public class MarkAbsentRequestDto
{
    [Required(ErrorMessage = "Vui lòng chọn người cao tuổi.")]
    [Range(1, int.MaxValue, ErrorMessage = "Mã người cao tuổi không hợp lệ.")]
    public int ElderlyId { get; set; }
}

public class UndoAttendanceRequestDto
{
    [Required(ErrorMessage = "Vui lòng chọn người cao tuổi.")]
    [Range(1, int.MaxValue, ErrorMessage = "Mã người cao tuổi không hợp lệ.")]
    public int ElderlyId { get; set; }
}

public class CheckOutRequestDto
{
    [Required(ErrorMessage = "Vui lòng chọn người cao tuổi.")]
    [Range(1, int.MaxValue, ErrorMessage = "Mã người cao tuổi không hợp lệ.")]
    public int ElderlyId { get; set; }

    /// <summary>Checkout bằng xe đưa đón (chỉ khi NCT có SHUTTLE approved).</summary>
    public bool ToShuttle { get; set; }

    // Registered pickup: staff may confirm direct comparison; legacy clients may submit ID digits.
    [Range(1, int.MaxValue)]
    public int? PickupPersonId { get; set; }

    public bool ConfirmedPickupInPerson { get; set; }

    [RegularExpression(@"^\d{4}$")]
    public string? IdCardLast4 { get; set; }

    // Staff attestation after calling the family contact saved in the elder's profile.
    public bool ConfirmedByPhone { get; set; }

    [StringLength(150)]
    public string? PhoneConfirmedPickupName { get; set; }

    [StringLength(30)]
    public string? PhoneConfirmedContactPhone { get; set; }
}

public class CheckOutResponseDto
{
    public int AttendanceId { get; set; }
    public int ElderlyId { get; set; }
    public DateOnly AttendanceDate { get; set; }
    public DateTime? CheckInAt { get; set; }
    public DateTime CheckOutAt { get; set; }
    public string Status { get; set; } = "CheckedOut";
    public bool IsCheckOutConfirmed { get; set; }
    public bool IsDropoffConfirmationRequired { get; set; }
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

    public bool IsCheckInConfirmed { get; set; }
    public bool IsCheckOutConfirmed { get; set; }
    public bool HasApprovedShuttle { get; set; }

    public bool IsDropoffConfirmationRequired { get; set; }
    public string? DropoffConfirmStatus { get; set; }
    public DateTime? DropoffConfirmDeadline { get; set; }
    public DateTime? DropoffConfirmedAt { get; set; }
}

public class CorrectAttendanceRequestDto
{
    /// <summary>Present | Absent — dùng khi sửa trạng thái điểm danh.</summary>
    [StringLength(30)]
    public string? Status { get; set; }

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
    public string? PickupVerificationNote { get; set; }

    public bool IsCheckInConfirmed { get; set; }
    public bool IsCheckOutConfirmed { get; set; }
    public bool HasApprovedShuttle { get; set; }

    public bool IsDropoffConfirmationRequired { get; set; }
    public string? DropoffConfirmStatus { get; set; }
    public DateTime? DropoffConfirmDeadline { get; set; }
    public DateTime? DropoffConfirmedAt { get; set; }
}

public class BatchConfirmResultDto
{
    public int ConfirmedCount { get; set; }
    public List<int> AttendanceIds { get; set; } = new();
}

public class AttendanceActionResult<T>
{
    public int StatusCode { get; init; }
    public ApiResponse<T> Body { get; init; } = null!;
}

public class ConfirmDropoffRequestDto
{
    public bool Agree { get; set; } = true;
}
