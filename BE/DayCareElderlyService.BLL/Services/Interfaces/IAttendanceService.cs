using DayCareElderlyService.BLL.DTOs.Attendance;

namespace DayCareElderlyService.BLL.Services.Interfaces;

public interface IAttendanceService
{
    Task<AttendanceActionResult<CheckInResponseDto>> CheckInAsync(int userId, CheckInRequestDto request);

    Task<AttendanceActionResult<CheckInResponseDto>> MarkAbsentAsync(int userId, MarkAbsentRequestDto request);

    Task<AttendanceActionResult<AttendanceDetailDto>> UndoAsync(int userId, UndoAttendanceRequestDto request);

    Task<AttendanceActionResult<BatchConfirmResultDto>> ConfirmCheckInAsync(int userId);

    /// <summary>Staff: mở lại điểm danh đã chốt (chưa checkout) để sửa rồi chốt sổ lại.</summary>
    Task<AttendanceActionResult<BatchConfirmResultDto>> ReopenCheckInAsync(int userId);

    Task<AttendanceActionResult<CheckOutResponseDto>> CheckOutAsync(int userId, CheckOutRequestDto request);
    Task<bool> CanViewPickupIdentityAsync(int userId, int elderlyId);

    /// <summary>
    /// Gia đình checkout NCT đi xe đưa đón (SHUTTLE) khi cụ đã về nhà — staff không checkout các case này.
    /// </summary>
    Task<AttendanceActionResult<CheckOutResponseDto>> FamilyShuttleCheckOutAsync(int userId, CheckOutRequestDto request);

    Task<AttendanceActionResult<BatchConfirmResultDto>> ConfirmCheckOutAsync(int userId);

    /// <summary>Staff: mở lại checkout đã chốt để sửa rồi chốt sổ lại.</summary>
    Task<AttendanceActionResult<BatchConfirmResultDto>> ReopenCheckOutAsync(int userId);

    Task<AttendanceActionResult<List<AttendanceListItemDto>>> GetListAsync(int userId, DateOnly? date);

    Task<AttendanceActionResult<AttendanceDetailDto>> GetByIdAsync(int userId, int attendanceId);

    Task<AttendanceActionResult<List<AttendanceListItemDto>>> GetHistoryByElderlyAsync(int userId, int elderlyId);

    Task<AttendanceActionResult<List<AttendanceListItemDto>>> GetPresentTodayAsync(int userId);

    Task<AttendanceActionResult<AttendanceDetailDto>> CorrectAsync(int userId, int attendanceId, CorrectAttendanceRequestDto request);

    Task<AttendanceActionResult<AttendanceDetailDto>> ConfirmDropoffAsync(int userId, int attendanceId, ConfirmDropoffRequestDto request);

    Task<int> AutoConfirmDropoffDueAsync(CancellationToken cancellationToken = default);
}
