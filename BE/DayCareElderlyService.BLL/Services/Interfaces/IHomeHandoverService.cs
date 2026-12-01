using DayCareElderlyService.BLL.DTOs.Attendance;

namespace DayCareElderlyService.BLL.Services.Interfaces;

/// <summary>Bàn giao cụ tại nhà (xe đưa đón) + gia đình xác nhận, quá hạn tự xác nhận</summary>
public interface IHomeHandoverService
{
    Task<AttendanceActionResult<HomeHandoverDto>> CreateAsync(int userId, CreateHomeHandoverDto request);

    /// <summary>Staff / Manager / Admin: mọi lượt bàn giao trong ngày</summary>
    Task<AttendanceActionResult<List<HomeHandoverDto>>> GetForCenterAsync(DateOnly? date);

    /// <summary>Gia đình: lượt bàn giao của các cụ mình liên kết</summary>
    Task<AttendanceActionResult<List<HomeHandoverDto>>> GetForFamilyAsync(int userId, DateOnly? date);

    Task<AttendanceActionResult<HomeHandoverDto>> ConfirmAsync(int userId, int handoverId, ConfirmHomeHandoverDto request);

    /// <summary>Chuyển các lượt Pending đã quá hạn sang AutoConfirmed. Trả về số lượt đã xử lý.</summary>
    Task<int> AutoConfirmDueAsync(CancellationToken cancellationToken = default);
}
