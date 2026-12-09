using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.Services;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.API.Controllers;

[ApiController]
[Route("api/family")]
[Authorize(Roles = "FamilyMember")]
public class FamilyServicesController : ControllerBase
{
    private readonly AppDbContext _context;

    public FamilyServicesController(AppDbContext context) => _context = context;

    public sealed class CreateAddServiceRegistrationDto
    {
        [Required, StringLength(50)]
        public string ServiceCode { get; set; } = string.Empty;

        [Range(1, int.MaxValue, ErrorMessage = "Vui lòng chọn người thân.")]
        public int ElderlyId { get; set; }

        [StringLength(500, ErrorMessage = "Ghi chú tối đa 500 ký tự.")]
        public string? RequestNote { get; set; }
    }

    public sealed record PackageRegistrationDto(
        int RegistrationId,
        string RegistrationCode,
        int ElderlyId,
        string ElderlyName,
        string PackageName,
        string RegistrationType,
        DateOnly StartDate,
        DateOnly? EndDate,
        decimal TotalAmount,
        string Status,
        DateTime CreatedAt);

    public sealed record AddServiceRegistrationDto(
        int AddServiceRegistrationId,
        string ServiceCode,
        string ServiceName,
        string Category,
        int ElderlyId,
        string ElderlyName,
        string Status,
        string? RequestNote,
        string? CenterNote,
        DateTime CreatedAt,
        DateTime? ReviewedAt);

    public sealed record AdditionalServiceChargeDto(
        int CareLogId, int ElderlyId, string ElderlyName, string ServiceName, DateTime UsedAt,
        decimal Amount, string PriceUnit, string PaymentStatus, DateTime? PaidAt, string? PaymentNote);

    [HttpGet("billing/additional-service-charges")]
    public async Task<IActionResult> GetAdditionalServiceCharges(CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse.Fail("Không xác thực được người dùng."));

        var rows = await _context.CareLogs.AsNoTracking()
            .Where(log => log.CareType == "ADDON" && log.Data != null
                && log.Elderly.ElderlyFamilyRelationships.Any(link => link.FamilyMember.UserId == userId.Value))
            .OrderByDescending(log => log.RecordedAt)
            .Select(log => new { log.CareLogId, log.ElderlyId, ElderlyName = log.Elderly.FullName, log.Description, log.Data, log.RecordedAt })
            .ToListAsync(cancellationToken);
        var serviceIds = rows.Select(row =>
        {
            try { using var json = JsonDocument.Parse(row.Data!); return json.RootElement.TryGetProperty("AddServiceId", out var id) ? id.GetInt32() : 0; }
            catch (JsonException) { return 0; }
        }).Where(id => id > 0).Distinct().ToList();
        var serviceCatalog = await _context.AddServices.AsNoTracking().Where(item => serviceIds.Contains(item.AddServiceId))
            .ToDictionaryAsync(item => item.AddServiceId, cancellationToken);
        var charges = new List<AdditionalServiceChargeDto>();
        foreach (var row in rows)
        {
            try
            {
                using var json = JsonDocument.Parse(row.Data!);
                var root = json.RootElement;
                var serviceId = root.TryGetProperty("AddServiceId", out var idNode) ? idNode.GetInt32() : 0;
                serviceCatalog.TryGetValue(serviceId, out var service);
                var amount = root.TryGetProperty("PriceAmount", out var amountNode) && amountNode.TryGetDecimal(out var capturedAmount) ? capturedAmount : service?.PriceAmount ?? 0;
                var unit = root.TryGetProperty("PriceUnit", out var unitNode) ? unitNode.GetString() ?? string.Empty : service?.PriceUnit ?? string.Empty;
                var status = root.TryGetProperty("PaymentStatus", out var statusNode) ? statusNode.GetString() ?? "Pending" : "Pending";
                if (status == "Included" || (root.TryGetProperty("RegistrationSource", out var sourceNode) && sourceNode.GetString() == "Gói dịch vụ chính")) continue;
                DateTime? paidAt = root.TryGetProperty("PaymentConfirmedAt", out var paidNode) && paidNode.ValueKind == JsonValueKind.String && paidNode.TryGetDateTime(out var parsedPaidAt) ? parsedPaidAt : null;
                var note = root.TryGetProperty("PaymentNote", out var noteNode) && noteNode.ValueKind == JsonValueKind.String ? noteNode.GetString() : null;
                charges.Add(new AdditionalServiceChargeDto(row.CareLogId, row.ElderlyId, row.ElderlyName, service?.ServiceName ?? row.Description, row.RecordedAt, amount, unit, status, paidAt, note));
            }
            catch (JsonException) { }
        }
        return Ok(ApiResponse<List<AdditionalServiceChargeDto>>.Ok(charges));
    }

    [HttpGet("services")]
    [ProducesResponseType(typeof(ApiResponse<List<PackageRegistrationDto>>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMyPackageRegistrations(CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse.Fail("Không xác thực được người dùng."));

        var packages = await _context.ServiceRegistrations.AsNoTracking()
            .Where(registration => registration.Elderly.ElderlyFamilyRelationships
                .Any(link => link.FamilyMember.UserId == userId.Value))
            .OrderByDescending(registration => registration.CreatedAt)
            .Select(registration => new PackageRegistrationDto(
                registration.RegistrationId,
                registration.RegistrationCode,
                registration.ElderlyId,
                registration.Elderly.FullName,
                registration.Package.PackageName,
                registration.RegistrationType,
                registration.StartDate,
                registration.EndDate,
                registration.TotalAmount,
                registration.Status,
                registration.CreatedAt))
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<List<PackageRegistrationDto>>.Ok(packages));
    }

    [HttpGet("add-service-registrations")]
    [ProducesResponseType(typeof(ApiResponse<List<AddServiceRegistrationDto>>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMyAddServiceRegistrations(CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse.Fail("Không xác thực được người dùng."));

        var registrations = await _context.AddServiceRegistrations.AsNoTracking()
            .Where(registration => registration.FamilyUserId == userId.Value)
            .OrderByDescending(registration => registration.CreatedAt)
            .Select(registration => new AddServiceRegistrationDto(
                registration.AddServiceRegistrationId,
                registration.AddService.Code,
                registration.AddService.ServiceName,
                registration.AddService.Category,
                registration.ElderlyId,
                registration.Elderly.FullName,
                registration.Status,
                registration.RequestNote,
                registration.CenterNote,
                registration.CreatedAt,
                registration.ReviewedAt))
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<List<AddServiceRegistrationDto>>.Ok(registrations));
    }

    [HttpPost("add-service-registrations")]
    [ProducesResponseType(typeof(ApiResponse<AddServiceRegistrationDto>), StatusCodes.Status201Created)]
    public async Task<IActionResult> RequestAddService(
        [FromBody] CreateAddServiceRegistrationDto dto,
        CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse.Fail("Không xác thực được người dùng."));

        var ownsElderly = await _context.ElderlyFamilyRelationships.AnyAsync(
            link => link.ElderlyId == dto.ElderlyId && link.FamilyMember.UserId == userId.Value,
            cancellationToken);
        if (!ownsElderly)
            return StatusCode(StatusCodes.Status403Forbidden, ApiResponse.Fail("Hồ sơ người thân không thuộc tài khoản này."));

        var service = await _context.AddServices.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Code == dto.ServiceCode && item.IsActive, cancellationToken);
        if (service == null)
            return NotFound(ApiResponse<AddServiceRegistrationDto>.Fail("Không tìm thấy dịch vụ bổ sung."));

        var hasOpenRequest = await _context.AddServiceRegistrations.AnyAsync(
            registration => registration.AddServiceId == service.AddServiceId
                && registration.ElderlyId == dto.ElderlyId
                && (registration.Status == "Pending" || registration.Status == "Approved"),
            cancellationToken);
        if (hasOpenRequest)
            return Conflict(ApiResponse<AddServiceRegistrationDto>.Fail("Dịch vụ này đã có yêu cầu đang chờ hoặc đã được xác nhận cho người thân."));

        var registration = new AddServiceRegistration
        {
            AddServiceId = service.AddServiceId,
            ElderlyId = dto.ElderlyId,
            FamilyUserId = userId.Value,
            Status = "Pending",
            RequestNote = string.IsNullOrWhiteSpace(dto.RequestNote) ? null : dto.RequestNote.Trim(),
            CreatedAt = VietnamTime.Now
        };

        _context.AddServiceRegistrations.Add(registration);
        await _context.SaveChangesAsync(cancellationToken);

        await CareLogShared.NotifyManagersAsync(
            _context,
            "Yêu cầu dịch vụ bổ sung mới",
            $"Gia đình gửi yêu cầu dịch vụ {service.ServiceName} cho người thân mã {dto.ElderlyId}.",
            "AddService",
            nameof(AddServiceRegistration),
            registration.AddServiceRegistrationId);
        await _context.SaveChangesAsync(cancellationToken);

        var result = await LoadAddServiceRegistration(registration.AddServiceRegistrationId, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ApiResponse<AddServiceRegistrationDto>.Ok(result, "Đã gửi yêu cầu. Trung tâm sẽ xác nhận phạm vi và chi phí."));
    }

    [HttpPost("add-service-registrations/{id:int}/cancel")]
    [ProducesResponseType(typeof(ApiResponse<AddServiceRegistrationDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> CancelAddServiceRegistration(int id, CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse.Fail("Không xác thực được người dùng."));

        var registration = await _context.AddServiceRegistrations.FirstOrDefaultAsync(
            item => item.AddServiceRegistrationId == id && item.FamilyUserId == userId.Value,
            cancellationToken);
        if (registration == null)
            return NotFound(ApiResponse<AddServiceRegistrationDto>.Fail("Không tìm thấy yêu cầu dịch vụ."));
        if (registration.Status != "Pending")
            return BadRequest(ApiResponse<AddServiceRegistrationDto>.Fail("Chỉ có thể hủy yêu cầu đang chờ trung tâm xác nhận."));

        registration.Status = "Cancelled";
        await _context.SaveChangesAsync(cancellationToken);
        return Ok(ApiResponse<AddServiceRegistrationDto>.Ok(
            await LoadAddServiceRegistration(id, cancellationToken),
            "Đã hủy yêu cầu dịch vụ."));
    }

    private Task<AddServiceRegistrationDto> LoadAddServiceRegistration(int id, CancellationToken cancellationToken) =>
        _context.AddServiceRegistrations.AsNoTracking()
            .Where(registration => registration.AddServiceRegistrationId == id)
            .Select(registration => new AddServiceRegistrationDto(
                registration.AddServiceRegistrationId,
                registration.AddService.Code,
                registration.AddService.ServiceName,
                registration.AddService.Category,
                registration.ElderlyId,
                registration.Elderly.FullName,
                registration.Status,
                registration.RequestNote,
                registration.CenterNote,
                registration.CreatedAt,
                registration.ReviewedAt))
            .FirstAsync(cancellationToken);

    private int? CurrentUserId()
    {
        var id = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub")
            ?? User.FindFirstValue("id");
        return int.TryParse(id, out var userId) ? userId : null;
    }
}
