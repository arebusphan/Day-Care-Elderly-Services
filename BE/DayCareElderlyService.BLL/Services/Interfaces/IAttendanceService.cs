using DayCareElderlyService.BLL.DTOs.Attendance;

namespace DayCareElderlyService.BLL.Services.Interfaces;

public interface IAttendanceService
{
    Task<AttendanceActionResult<CheckInResponseDto>> CheckInAsync(int userId, CheckInRequestDto request);

    Task<AttendanceActionResult<CheckOutResponseDto>> CheckOutAsync(int userId, CheckOutRequestDto request);

    Task<AttendanceActionResult<List<AttendanceListItemDto>>> GetListAsync(int userId, DateOnly? date);

    Task<AttendanceActionResult<AttendanceDetailDto>> GetByIdAsync(int userId, int attendanceId);

    Task<AttendanceActionResult<List<AttendanceListItemDto>>> GetHistoryByElderlyAsync(int userId, int elderlyId);

    Task<AttendanceActionResult<List<AttendanceListItemDto>>> GetPresentTodayAsync(int userId);

    Task<AttendanceActionResult<AttendanceDetailDto>> CorrectAsync(int userId, int attendanceId, CorrectAttendanceRequestDto request);

    /// <summary>
    /// Gia đình xác nhận đã về nhà.
    /// </summary>
    Task<AttendanceActionResult<AttendanceDetailDto>> ConfirmDropoffAsync(int userId, int attendanceId, ConfirmDropoffRequestDto request);

    /// <summary>
    /// Job nền: tự chuyển Pending → AutoConfirmed nếu quá hạn.
    /// </summary>
    Task<int> AutoConfirmDropoffDueAsync(CancellationToken cancellationToken = default);
}
