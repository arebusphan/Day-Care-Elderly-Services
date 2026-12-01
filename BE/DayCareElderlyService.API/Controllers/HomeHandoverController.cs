using System.Security.Claims;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.Attendance;
using DayCareElderlyService.BLL.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Bàn giao cụ tại nhà khi đi xe đưa đón (BR-HO-01..05).
/// Nhân viên ghi nhận đón / trả, gia đình xác nhận hoặc báo sai; quá hạn hệ thống tự xác nhận.
/// </summary>
[ApiController]
[Route("api")]
[Authorize]
public class HomeHandoverController : ControllerBase
{
    private readonly IHomeHandoverService _service;
    private readonly ILogger<HomeHandoverController> _logger;

    public HomeHandoverController(IHomeHandoverService service, ILogger<HomeHandoverController> logger)
    {
        _service = service;
        _logger = logger;
    }

    /// <summary>Nhân viên: đã đón cụ tại nhà (Pickup) / đã trả cụ về nhà (Dropoff)</summary>
    [HttpPost("attendance/home-handovers")]
    [Authorize(Roles = "Staff")]
    public Task<IActionResult> Create([FromBody] CreateHomeHandoverDto request) =>
        RunAsync<HomeHandoverDto>(userId => _service.CreateAsync(userId, request), "ghi nhận bàn giao tại nhà");

    /// <summary>Nhân viên / Quản lý: các lượt bàn giao tại nhà trong ngày</summary>
    [HttpGet("attendance/home-handovers")]
    [Authorize(Roles = "Staff,Center,CenterManager,Admin")]
    public Task<IActionResult> GetForCenter([FromQuery] DateOnly? date) =>
        RunAsync<List<HomeHandoverDto>>(_ => _service.GetForCenterAsync(date), "lấy danh sách bàn giao tại nhà");

    /// <summary>Gia đình: các lượt bàn giao của cụ nhà mình</summary>
    [HttpGet("family/home-handovers")]
    [Authorize(Roles = "FamilyMember")]
    public Task<IActionResult> GetForFamily([FromQuery] DateOnly? date) =>
        RunAsync<List<HomeHandoverDto>>(userId => _service.GetForFamilyAsync(userId, date), "lấy danh sách bàn giao tại nhà");

    /// <summary>Gia đình: xác nhận (agree = true) hoặc báo sai (agree = false + reason)</summary>
    [HttpPost("family/home-handovers/{handoverId:int}/confirm")]
    [Authorize(Roles = "FamilyMember")]
    public Task<IActionResult> Confirm(int handoverId, [FromBody] ConfirmHomeHandoverDto request) =>
        RunAsync<HomeHandoverDto>(userId => _service.ConfirmAsync(userId, handoverId, request), "xác nhận bàn giao tại nhà");

    private async Task<IActionResult> RunAsync<T>(Func<int, Task<AttendanceActionResult<T>>> action, string what)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<T>.Fail("Dữ liệu không hợp lệ.", errors));
        }

        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub") ?? User.FindFirstValue("id");
        if (!int.TryParse(idStr, out var userId))
            return Unauthorized(ApiResponse<T>.Fail("Không xác thực được người dùng. Vui lòng đăng nhập lại."));

        try
        {
            var result = await action(userId);
            return StatusCode(result.StatusCode, result.Body);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi {What}", what);
            return StatusCode(500, ApiResponse<T>.Fail($"Lỗi máy chủ khi {what}."));
        }
    }
}
