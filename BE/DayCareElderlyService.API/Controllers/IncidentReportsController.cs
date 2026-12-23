using System.Security.Claims;
using System.Threading.Tasks;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.IncidentReport;
using DayCareElderlyService.BLL.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace DayCareElderlyService.API.Controllers;

[ApiController]
[Route("api/incident-reports")]
[Authorize(Roles = "Staff,Center,CenterManager,Admin")]
public class IncidentReportsController : ControllerBase
{
    private readonly IIncidentReportService _incidentService;

    public IncidentReportsController(IIncidentReportService incidentService)
    {
        _incidentService = incidentService;
    }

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

    /// <summary>
    /// Tạo sự cố mới
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> CreateIncident([FromBody] CreateIncidentReportDto dto)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<IncidentReportDto>.Fail("Dữ liệu không hợp lệ.", errors));
        }

        var userId = GetCurrentUserId();
        if (!userId.HasValue)
        {
            return Unauthorized(ApiResponse.Fail("Không xác định được danh tính người dùng."));
        }

        var result = await _incidentService.CreateIncidentAsync(userId.Value, dto);
        if (!result.Success)
        {
            return BadRequest(result);
        }

        return StatusCode(StatusCodes.Status201Created, result);
    }

    /// <summary>
    /// Lấy danh sách sự cố có lọc và phân trang
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(ApiResponse<PagedResult<IncidentReportDto>>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetIncidents([FromQuery] IncidentReportFilterDto filter)
    {
        var result = await _incidentService.GetIncidentsPagedAsync(filter);
        return Ok(result);
    }

    /// <summary>
    /// Danh sách Bác sĩ / Nhân viên Y tế để phân công hoặc ghi nhận quyết định xử lý sự cố
    /// </summary>
    [HttpGet("medical-staff")]
    [ProducesResponseType(typeof(ApiResponse<List<MedicalStaffOptionDto>>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMedicalStaffOptions()
    {
        return Ok(await _incidentService.GetMedicalStaffOptionsAsync());
    }

    /// <summary>
    /// Danh sách người cao tuổi đang hoạt động (nhẹ, dùng cho ô chọn có tìm kiếm)
    /// </summary>
    [HttpGet("elderly-options")]
    [ProducesResponseType(typeof(ApiResponse<List<ElderlyOptionDto>>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetElderlyOptions([FromQuery] string? search = null)
    {
        return Ok(await _incidentService.GetElderlyOptionsAsync(search));
    }

    /// <summary>
    /// Danh sách vật tư y tế đang hoạt động (nhẹ, dùng cho ô chọn có tìm kiếm)
    /// </summary>
    [HttpGet("supply-options")]
    [ProducesResponseType(typeof(ApiResponse<List<SupplyOptionDto>>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSupplyOptions([FromQuery] string? search = null)
    {
        return Ok(await _incidentService.GetSupplyOptionsAsync(search));
    }

    /// <summary>
    /// Xem chi tiết một sự cố theo ID
    /// </summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetIncidentById(int id)
    {
        var result = await _incidentService.GetIncidentByIdAsync(id);
        if (!result.Success)
        {
            return NotFound(result);
        }
        return Ok(result);
    }

    /// <summary>
    /// Cập nhật thông tin sự cố (không cho phép sửa IsSupplyConfirmed tại đây)
    /// </summary>
    [HttpPut("{id:int}")]
    [IncidentAccess]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> UpdateIncident(int id, [FromBody] UpdateIncidentReportDto dto)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<IncidentReportDto>.Fail("Dữ liệu không hợp lệ.", errors));
        }

        var result = await _incidentService.UpdateIncidentAsync(id, dto);
        if (!result.Success)
        {
            if (result.Errors?.Contains("INCIDENT_NOT_FOUND") == true)
            {
                return NotFound(result);
            }
            return BadRequest(result);
        }

        return Ok(result);
    }

    /// <summary>
    /// Cập nhật trạng thái xử lý sự cố (Open, InProgress, Resolved)
    /// </summary>
    [HttpPatch("{id:int}/status")]
    [IncidentAccess]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateIncidentStatusDto dto)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<IncidentReportDto>.Fail("Dữ liệu không hợp lệ.", errors));
        }

        var userId = GetCurrentUserId();
        var result = userId.HasValue
            ? await _incidentService.UpdateIncidentStatusAsync(userId.Value, id, dto)
            : await _incidentService.UpdateIncidentStatusAsync(id, dto);
        if (!result.Success)
        {
            if (result.Errors?.Contains("INCIDENT_NOT_FOUND") == true)
            {
                return NotFound(result);
            }
            return BadRequest(result);
        }

        return Ok(result);
    }

    /// <summary>
    /// Bác sĩ / Nhân viên Y tế / Quản lý trung tâm ghi nhận quyết định xử lý chuyên môn cho sự cố
    /// </summary>
    [HttpPatch("{id:int}/medical-decision")]
    [IncidentAccess]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RecordMedicalDecision(int id, [FromBody] RecordMedicalDecisionDto dto)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<IncidentReportDto>.Fail("Dữ liệu không hợp lệ.", errors));
        }

        var userId = GetCurrentUserId();
        if (!userId.HasValue)
        {
            return Unauthorized(ApiResponse.Fail("Không xác định được danh tính người dùng."));
        }

        var result = await _incidentService.RecordMedicalDecisionAsync(userId.Value, id, dto);
        if (!result.Success)
        {
            if (result.Errors?.Contains("INCIDENT_NOT_FOUND") == true)
            {
                return NotFound(result);
            }
            return BadRequest(result);
        }

        return Ok(result);
    }

    /// <summary>
    /// Xác nhận hoặc hủy xác nhận vật tư cho sự cố
    /// </summary>
    [HttpPatch("{id:int}/supply-confirmation")]
    [IncidentAccess]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiResponse<IncidentReportDto>), StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> UpdateSupplyConfirmation(int id, [FromBody] UpdateSupplyConfirmationDto dto)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<IncidentReportDto>.Fail("Dữ liệu không hợp lệ.", errors));
        }

        var result = await _incidentService.UpdateSupplyConfirmationAsync(id, dto);
        if (!result.Success)
        {
            if (result.Errors?.Contains("INCIDENT_NOT_FOUND") == true)
            {
                return NotFound(result);
            }
            return BadRequest(result);
        }

        return Ok(result);
    }

    /// <summary>
    /// Xóa sự cố chưa xác nhận vật tư (Trả về 409 Conflict nếu đã xác nhận vật tư)
    /// </summary>
    [HttpDelete("{id:int}")]
    [IncidentAccess(ForDelete = true)]
    [ProducesResponseType(typeof(ApiResponse<bool>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<bool>), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ApiResponse<bool>), StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> DeleteIncident(int id)
    {
        var result = await _incidentService.DeleteIncidentAsync(id);
        if (!result.Success)
        {
            if (result.Errors?.Contains("INCIDENT_NOT_FOUND") == true)
            {
                return NotFound(result);
            }
            if (result.Errors?.Contains("SUPPLY_ALREADY_CONFIRMED") == true)
            {
                return StatusCode(StatusCodes.Status409Conflict, result);
            }
            return BadRequest(result);
        }

        return Ok(result);
    }
}
