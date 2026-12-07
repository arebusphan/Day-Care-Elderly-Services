using System.Security.Claims;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.MedicalSupply;
using DayCareElderlyService.BLL.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Mục "Thanh Toán Vật Tư" cho Staff / Center:
/// tổng hợp vật tư đã sử dụng cho từng người cao tuổi theo ngày (từ sự cố và chăm sóc trực tiếp),
/// theo dõi danh sách chờ thanh toán và xác nhận hoàn thành khi gia đình thanh toán tại trung tâm.
/// </summary>
[ApiController]
[Route("api/staff/supply-payments")]
[Authorize(Roles = "Staff,Center,CenterManager,Admin")]
public class StaffSupplyPaymentsController : ControllerBase
{
    private readonly ISupplySettlementService _service;

    public StaffSupplyPaymentsController(ISupplySettlementService service)
    {
        _service = service;
    }

    /// <summary>Danh sách vật tư đã dùng chia theo Chờ thanh toán và Đã hoàn thành</summary>
    [HttpGet]
    [ProducesResponseType(typeof(ApiResponse<SupplySettlementBoardDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetBoard(
        [FromQuery] DateOnly? date,
        [FromQuery] bool includePreviousUnpaid = true,
        [FromQuery] bool allDates = false,
        [FromQuery] string? search = null)
    {
        return Ok(await _service.GetBoardAsync(date, includePreviousUnpaid, allDates, search));
    }

    /// <summary>Staff ghi nhận vật tư y tế đã dùng trực tiếp cho người cao tuổi (ngoài sự cố)</summary>
    [HttpPost("usage")]
    [ProducesResponseType(typeof(ApiResponse<ElderlySupplySettlementGroupDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<ElderlySupplySettlementGroupDto>), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> RecordDirectUsage([FromBody] RecordElderlySupplyUsageDto dto)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse<object>.Fail("Không xác thực được người dùng."));

        var res = await _service.RecordDirectUsageAsync(userId.Value, dto);
        return res.Success ? Ok(res) : BadRequest(res);
    }

    /// <summary>Xác nhận gia đình đã thanh toán vật tư tại trung tâm -> chuyển sang Đã hoàn thành</summary>
    [HttpPost("confirm")]
    [ProducesResponseType(typeof(ApiResponse<ElderlySupplySettlementGroupDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<ElderlySupplySettlementGroupDto>), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ConfirmPayment([FromBody] ConfirmSupplyPaymentDto dto)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse<object>.Fail("Không xác thực được người dùng."));

        var res = await _service.ConfirmPaymentAsync(userId.Value, dto);
        return res.Success ? Ok(res) : BadRequest(res);
    }

    private int? CurrentUserId()
    {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return int.TryParse(idStr, out var id) ? id : null;
    }
}
