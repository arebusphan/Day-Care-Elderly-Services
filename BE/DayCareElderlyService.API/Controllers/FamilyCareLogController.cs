using System.Security.Claims;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.CareLog;
using DayCareElderlyService.BLL.DTOs.IncidentReport;
using DayCareElderlyService.BLL.DTOs.Schedule;
using DayCareElderlyService.BLL.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Care log phía gia đình: chỉ xem, không có mục nội bộ
/// </summary>
[ApiController]
[Route("api/family")]
[Authorize(Roles = "FamilyMember")]
public class FamilyCareLogController : ControllerBase
{
    private readonly IFamilyCareLogService _familyCareLogService;
    private readonly ILogger<FamilyCareLogController> _logger;

    public FamilyCareLogController(IFamilyCareLogService familyCareLogService, ILogger<FamilyCareLogController> logger)
    {
        _familyCareLogService = familyCareLogService;
        _logger = logger;
    }

    /// <summary>
    /// Care log 1 ngày của cụ (mặc định hôm nay), gồm mục thuốc đã ghi
    /// </summary>
    [HttpGet("care-logs/{elderlyId:int}")]
    [HttpGet("elderly/{elderlyId:int}/care-logs")]
    [ProducesResponseType(typeof(ApiResponse<CareLogDayDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetDay(int elderlyId, [FromQuery] DateOnly? date) =>
        RunAsync(userId => _familyCareLogService.GetDayAsync(userId, elderlyId, date), "lấy care log");

    /// <summary>
    /// Lịch sử care log theo ngày (mặc định 30 ngày gần nhất, tối đa 92 ngày)
    /// </summary>
    [HttpGet("care-logs/{elderlyId:int}/history")]
    [ProducesResponseType(typeof(ApiResponse<List<CareLogDaySummaryDto>>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetHistory(int elderlyId, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to) =>
        RunAsync(userId => _familyCareLogService.GetHistoryAsync(userId, elderlyId, from, to), "lấy lịch sử care log");

    /// <summary>
    /// Dòng thời gian chăm sóc của cụ trong tối đa 90 ngày gần nhất
    /// </summary>
    [HttpGet("care-logs/{elderlyId:int}/timeline")]
    [ProducesResponseType(typeof(ApiResponse<List<CareLogDayDto>>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetTimeline(int elderlyId, [FromQuery] int days = 30) =>
        RunAsync(userId => _familyCareLogService.GetTimelineAsync(userId, elderlyId, days), "lấy dòng thời gian chăm sóc");

    /// <summary>
    /// Các lần đo chỉ số và lịch sử uống thuốc trong N ngày gần nhất (mặc định 30)
    /// </summary>
    [HttpGet("care-logs/{elderlyId:int}/health")]
    [ProducesResponseType(typeof(ApiResponse<HealthHistoryDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetHealth(int elderlyId, [FromQuery] int days = 30) =>
        RunAsync(userId => _familyCareLogService.GetHealthAsync(userId, elderlyId, days), "lấy lịch sử sức khỏe");

    /// <summary>
    /// Lịch hoạt động theo gói của cụ trong ngày (mặc định hôm nay) và việc nào đã làm
    /// </summary>
    [HttpGet("care-logs/{elderlyId:int}/schedule")]
    [ProducesResponseType(typeof(ApiResponse<ScheduleDayDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetSchedule(int elderlyId, [FromQuery] DateOnly? date) =>
        RunAsync(userId => _familyCareLogService.GetScheduleAsync(userId, elderlyId, date), "lấy lịch hoạt động");

    /// <summary>
    /// Sự cố và cảnh báo của các cụ nhà mình trong N ngày gần nhất (mặc định 30)
    /// </summary>
    [HttpGet("incidents")]
    [ProducesResponseType(typeof(ApiResponse<List<IncidentDto>>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetIncidents([FromQuery] int days = 30) =>
        RunAsync(userId => _familyCareLogService.GetIncidentsAsync(userId, days), "lấy danh sách sự cố");

    /// <summary>
    /// Chi tiết một sự cố của người thân (kèm ảnh và hướng dẫn xử lý)
    /// </summary>
    [HttpGet("incidents/{incidentId:int}")]
    [ProducesResponseType(typeof(ApiResponse<IncidentDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<IActionResult> GetIncidentById(int incidentId) =>
        RunAsync(userId => _familyCareLogService.GetIncidentByIdAsync(userId, incidentId), "lấy chi tiết sự cố");

    /// <summary>
    /// Bảng kê vật tư y tế đã dùng khi xử lý sự cố của người thân
    /// </summary>
    [HttpGet("incidents/{incidentId:int}/supplies")]
    [ProducesResponseType(typeof(ApiResponse<List<IncidentSupplyUsageDto>>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<IActionResult> GetIncidentSupplies(int incidentId) =>
        RunAsync(userId => _familyCareLogService.GetIncidentSuppliesAsync(userId, incidentId), "lấy bảng kê vật tư sự cố");

    private int? GetCurrentUserId()
    {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier)
                 ?? User.FindFirstValue("sub")
                 ?? User.FindFirstValue("id")
                 ?? User.FindFirst("nameid")?.Value;

        if (int.TryParse(idStr, out var id))
        {
            return id;
        }
        return null;
    }

    private async Task<IActionResult> RunAsync<T>(Func<int, Task<ApiResponse<T>>> action, string actionName)
    {
        try
        {
            var userId = GetCurrentUserId();
            if (userId == null)
            {
                return Unauthorized(ApiResponse<T>.Fail("Không xác thực được người dùng. Vui lòng đăng nhập lại."));
            }

            var result = await action(userId.Value);
            if (AccessDenied.Is(result))
            {
                // NFR-03 / DS-03b: cụ không thuộc gia đình này → 403
                return StatusCode(StatusCodes.Status403Forbidden, result);
            }
            if (!result.Success && result.Errors?.Contains("INCIDENT_NOT_FOUND") == true)
            {
                return NotFound(result);
            }
            if (!result.Success)
            {
                return BadRequest(result);
            }

            return Ok(result);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi {Action}: {Message}", actionName, ex.Message);
            return StatusCode(500, ApiResponse<T>.Fail($"Lỗi máy chủ khi {actionName}."));
        }
    }
}
