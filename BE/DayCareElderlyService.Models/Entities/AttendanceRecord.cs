using System;
using System.Collections.Generic;

namespace DayCareElderlyService.Models.Entities;

public partial class AttendanceRecord
{
    public int AttendanceId { get; set; }

    public int ElderlyId { get; set; }

    public int? RegistrationId { get; set; }

    public DateOnly AttendanceDate { get; set; }

    public string Status { get; set; } = "Present";

    public TimeOnly? CheckInTime { get; set; }

    public TimeOnly? CheckOutTime { get; set; }

    public DateTime? CheckInAt { get; set; }

    public DateTime? CheckOutAt { get; set; }

    public int? CheckedInBy { get; set; }

    public int? CheckedOutBy { get; set; }

    public string? Notes { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? UpdatedAt { get; set; }

    public int? UpdatedBy { get; set; }

    public string? CorrectionReason { get; set; }

    /// <summary>
    /// false = staff đã bấm Check-in/Vắng nhưng chưa "Xác nhận điểm danh" (chưa gửi noti).
    /// </summary>
    public bool IsCheckInConfirmed { get; set; }

    /// <summary>
    /// false = staff đã bấm Checkout nhưng chưa "Xác nhận checkout" (chưa gửi noti).
    /// </summary>
    public bool IsCheckOutConfirmed { get; set; }

    /// <summary>
    /// Gia đình xác nhận đã về nhà khi nhân viên check-out theo xe đưa đón.
    /// </summary>
    public bool IsDropoffConfirmationRequired { get; set; }

    /// <summary>
    /// "Pending" | "Confirmed" | "AutoConfirmed"
    /// </summary>
    public string? DropoffConfirmStatus { get; set; }

    /// <summary>Hạn xác nhận của gia đình (theo giờ VN).</summary>
    public DateTime? DropoffConfirmDeadline { get; set; }

    public DateTime? DropoffConfirmedAt { get; set; }
    public int? DropoffConfirmedBy { get; set; }

    public virtual User? CheckedInByNavigation { get; set; }

    public virtual User? CheckedOutByNavigation { get; set; }

    public virtual ElderlyMember Elderly { get; set; } = null!;

    public virtual ServiceRegistration? Registration { get; set; }
}
