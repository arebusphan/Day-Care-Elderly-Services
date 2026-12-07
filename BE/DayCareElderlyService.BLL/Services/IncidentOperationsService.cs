using System.Text.Json;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.CareLog;
using DayCareElderlyService.BLL.DTOs.IncidentReport;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// F-14 / WF-05: vật tư dùng khi xử lý sự cố → trừ kho qua SupplyTransactions, tính phí riêng, báo gia đình.
/// Kèm ảnh sự cố (SRS 3.9.1).
/// </summary>
public class IncidentOperationsService : IIncidentOperationsService
{
    private const int MaxPhotosPerIncident = 10;
    private const long MaxPhotoBytes = 5 * 1024 * 1024;
    private static readonly string[] AllowedTypes = { "image/jpeg", "image/png", "image/webp" };

    private readonly AppDbContext _context;
    private readonly IImageStorageService _imageStorage;

    public IncidentOperationsService(AppDbContext context, IImageStorageService imageStorage)
    {
        _context = context;
        _imageStorage = imageStorage;
    }

    public async Task<ApiResponse<List<IncidentSupplyUsageDto>>> RecordSuppliesAsync(int userId, int incidentId, RecordIncidentSuppliesDto dto)
    {
        var incident = await _context.IncidentReports
            .Include(i => i.Elderly)
            .FirstOrDefaultAsync(i => i.IncidentId == incidentId);
        if (incident == null)
        {
            return ApiResponse<List<IncidentSupplyUsageDto>>.Fail("Không tìm thấy sự cố.", new List<string> { "INCIDENT_NOT_FOUND" });
        }

        var deduct = await SupplyStock.ValidateAndDeductItemsAsync(
            _context,
            dto.Items.Select(i => new SupplyStock.DeductLine(i.SupplyId, i.Quantity)),
            SupplyStock.TypeIncident,
            userId,
            dto.Notes,
            incident.ElderlyId,
            incident.IncidentId);
        if (!deduct.Success)
        {
            return ApiResponse<List<IncidentSupplyUsageDto>>.Fail(deduct.ErrorMessage!, deduct.Errors);
        }

        incident.SupplyChargeAmount += deduct.TotalCharge;
        incident.IsSupplyConfirmed = true;

        await CareLogShared.NotifyFamilyAsync(_context, incident.ElderlyId,
            $"Vật tư dùng khi xử lý sự cố của {incident.Elderly.FullName}",
            deduct.TotalCharge > 0
                ? $"{deduct.UsedSummary}. Phí vật tư tính riêng: {deduct.TotalCharge:N0} đ (tổng {incident.SupplyChargeAmount:N0} đ). Thanh toán khi đón cụ tại trung tâm."
                : $"{deduct.UsedSummary}. Không phát sinh phí.",
            "IncidentSupply", nameof(IncidentReport), incident.IncidentId);

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "RECORD_INCIDENT_SUPPLIES", nameof(IncidentReport),
            incident.IncidentId.ToString(), new { dto.Items, Charge = deduct.TotalCharge });

        return await GetSupplyUsageAsync(incidentId);
    }

    public async Task<ApiResponse<List<IncidentSupplyUsageDto>>> GetSupplyUsageAsync(int incidentId)
    {
        var exists = await _context.IncidentReports.AnyAsync(i => i.IncidentId == incidentId);
        if (!exists)
        {
            return ApiResponse<List<IncidentSupplyUsageDto>>.Fail("Không tìm thấy sự cố.", new List<string> { "INCIDENT_NOT_FOUND" });
        }

        var rows = await _context.SupplyTransactions
            .Where(t => t.IncidentId == incidentId)
            .OrderByDescending(t => t.OccurredAt)
            .Select(t => new IncidentSupplyUsageDto
            {
                SupplyTransactionId = t.SupplyTransactionId,
                SupplyId = t.SupplyId,
                SupplyName = t.Supply.SupplyName,
                Unit = t.Supply.Unit,
                Quantity = t.Quantity,
                UnitPrice = t.UnitPrice ?? 0,
                Amount = (t.UnitPrice ?? 0) * t.Quantity,
                OccurredAt = t.OccurredAt,
                RecordedByName = t.RecordedByNavigation.FullName,
                Notes = t.Notes
            })
            .ToListAsync();

        return ApiResponse<List<IncidentSupplyUsageDto>>.Ok(rows, "Lấy danh sách vật tư đã dùng thành công.");
    }

    public async Task<ApiResponse<List<string>>> AddPhotosAsync(int userId, int incidentId, List<PhotoUploadFile> files)
    {
        var incident = await _context.IncidentReports.FirstOrDefaultAsync(i => i.IncidentId == incidentId);
        if (incident == null)
        {
            return ApiResponse<List<string>>.Fail("Không tìm thấy sự cố.", new List<string> { "INCIDENT_NOT_FOUND" });
        }
        if (files.Count == 0)
        {
            return ApiResponse<List<string>>.Fail("Vui lòng chọn ít nhất một ảnh.");
        }

        var urls = IncidentReportService.ParsePhotoUrls(incident.PhotoUrls);
        if (urls.Count + files.Count > MaxPhotosPerIncident)
        {
            return ApiResponse<List<string>>.Fail($"Mỗi sự cố tối đa {MaxPhotosPerIncident} ảnh.");
        }
        foreach (var file in files)
        {
            if (!AllowedTypes.Contains(file.ContentType.ToLowerInvariant()))
                return ApiResponse<List<string>>.Fail($"Ảnh \"{file.FileName}\" không hợp lệ. Chỉ nhận jpg, png, webp.");
            if (file.Length <= 0 || file.Length > MaxPhotoBytes)
                return ApiResponse<List<string>>.Fail($"Ảnh \"{file.FileName}\" phải lớn hơn 0 và tối đa 5MB.");
        }

        foreach (var file in files)
        {
            var publicId = $"incident-{incidentId}-{Guid.NewGuid():N}";
            urls.Add(await _imageStorage.UploadAsync(file.Content, file.FileName, publicId));
        }

        incident.PhotoUrls = JsonSerializer.Serialize(urls);
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "ADD_INCIDENT_PHOTOS", nameof(IncidentReport),
            incident.IncidentId.ToString(), new { Count = files.Count });

        return ApiResponse<List<string>>.Ok(urls, "Đã tải ảnh sự cố.");
    }
}
