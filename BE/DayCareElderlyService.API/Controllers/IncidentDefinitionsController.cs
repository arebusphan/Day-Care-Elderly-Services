using System.Security.Claims;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.IncidentReport;
using DayCareElderlyService.BLL.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DayCareElderlyService.API.Controllers;

[ApiController]
[Route("api/incident-definitions")]
[Authorize(Roles = "Staff,Center,CenterManager,Admin")]
public class IncidentDefinitionsController : ControllerBase
{
    private readonly IIncidentDefinitionService _service;

    public IncidentDefinitionsController(IIncidentDefinitionService service)
    {
        _service = service;
    }

    [HttpGet]
    [ProducesResponseType(typeof(ApiResponse<List<IncidentDefinitionDto>>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(
        [FromQuery] bool includeInactive = false,
        [FromQuery] string? category = null,
        [FromQuery] string? severity = null,
        [FromQuery] string? search = null)
    {
        return Ok(await _service.GetAllAsync(includeInactive, category, severity, search));
    }

    [HttpPost]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    [ProducesResponseType(typeof(ApiResponse<IncidentDefinitionDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiResponse<IncidentDefinitionDto>), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Create([FromBody] SaveIncidentDefinitionDto dto)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<IncidentDefinitionDto>.Fail("Dữ liệu không hợp lệ.", errors));
        }

        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized(ApiResponse.Fail("Không xác định được danh tính người dùng."));

        var result = await _service.CreateAsync(userId.Value, dto);
        if (!result.Success) return BadRequest(result);
        return StatusCode(StatusCodes.Status201Created, result);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    [ProducesResponseType(typeof(ApiResponse<IncidentDefinitionDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<IncidentDefinitionDto>), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Update(int id, [FromBody] SaveIncidentDefinitionDto dto)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).ToList();
            return BadRequest(ApiResponse<IncidentDefinitionDto>.Fail("Dữ liệu không hợp lệ.", errors));
        }

        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized(ApiResponse.Fail("Không xác định được danh tính người dùng."));

        var result = await _service.UpdateAsync(userId.Value, id, dto);
        if (!result.Success)
        {
            if (result.Errors?.Contains("DEFINITION_NOT_FOUND") == true) return NotFound(result);
            return BadRequest(result);
        }

        return Ok(result);
    }

    [HttpPatch("{id:int}/toggle-status")]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    [ProducesResponseType(typeof(ApiResponse<IncidentDefinitionDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> ToggleStatus(int id)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized(ApiResponse.Fail("Không xác định được danh tính người dùng."));

        var result = await _service.ToggleStatusAsync(userId.Value, id);
        if (!result.Success)
        {
            if (result.Errors?.Contains("DEFINITION_NOT_FOUND") == true) return NotFound(result);
            return BadRequest(result);
        }

        return Ok(result);
    }

    private int? GetCurrentUserId()
    {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier)
                 ?? User.FindFirstValue("sub")
                 ?? User.FindFirstValue("id")
                 ?? User.FindFirst("nameid")?.Value;
        return int.TryParse(idStr, out var id) ? id : null;
    }
}
