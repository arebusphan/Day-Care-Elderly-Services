using System.Text.Json;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.CareLog;
using DayCareElderlyService.BLL.DTOs.IncidentReport;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// Truy vấn và map dùng chung giữa CareLogService (staff) và FamilyCareLogService (gia đình)
/// </summary>
public static class CareLogShared
{
    public static IQueryable<CareLog> CareLogQuery(AppDbContext context) =>
        context.CareLogs
            .Include(c => c.Staff)
            .Include(c => c.CareLogPhotos);

    public static IQueryable<IncidentReport> IncidentQuery(AppDbContext context) =>
        context.IncidentReports
            .Include(i => i.Elderly)
            .Include(i => i.ReportedByNavigation)
            .Include(i => i.IncidentDefinition)
            .Include(i => i.DecisionByNavigation).ThenInclude(u => u!.StaffProfile);

    public static IQueryable<MedicationRecord> DoseQuery(AppDbContext context) =>
        context.MedicationRecords
            .Include(r => r.MedicationPlan).ThenInclude(p => p.Elderly)
            .Include(r => r.Staff);

    /// <summary>
    /// Care log 1 ngày của 1 cụ. includeInternal = false: ẩn mục nội bộ (dành cho gia đình).
    /// </summary>
    public static async Task<CareLogDayDto> BuildDayAsync(AppDbContext context, ElderlyMember elderly, DateOnly date, bool includeInternal)
    {
        var (from, to) = VietnamTime.DayRange(date);
        var query = CareLogQuery(context)
            .Where(c => c.ElderlyId == elderly.ElderlyId && c.RecordedAt >= from && c.RecordedAt < to);

        if (!includeInternal)
        {
            query = query.Where(c => !c.IsInternal);
        }

        var logs = await query.OrderBy(c => c.RecordedAt).ToListAsync();
        var medicalDone = logs.FirstOrDefault(c => c.CareType == CareLogTypes.MedicalDone);
        var closed = logs.FirstOrDefault(c => c.CareType == CareLogTypes.Close);

        return new CareLogDayDto
        {
            ElderlyId = elderly.ElderlyId,
            ElderlyName = elderly.FullName,
            Date = date,
            IsMedicalDone = medicalDone != null,
            MedicalDoneAt = medicalDone?.RecordedAt,
            IsClosed = closed != null,
            ClosedAt = closed?.RecordedAt,
            ClosedBy = closed?.Staff?.FullName,
            Entries = await ToEntryDtosAsync(context, logs, withEditInfo: includeInternal)
        };
    }

    /// <summary>Kèm "đã sửa lúc / lý do" lấy từ nhật ký kiểm toán (chỉ cho staff).</summary>
    private static async Task<List<CareLogEntryDto>> ToEntryDtosAsync(AppDbContext context, List<CareLog> logs, bool withEditInfo)
    {
        var entries = logs.Select(ToEntryDto).ToList();
        if (!withEditInfo || entries.Count == 0) return entries;

        var ids = entries.Select(e => e.CareLogId.ToString()).ToList();
        var edits = await context.AuditLogs.AsNoTracking()
            .Where(a => a.EntityName == nameof(CareLog) && a.Action == "UPDATE_CARE_LOG" && ids.Contains(a.EntityId!))
            .OrderBy(a => a.AuditLogId)
            .Select(a => new { a.EntityId, a.Details })
            .ToListAsync();

        foreach (var entry in entries)
        {
            var last = edits.LastOrDefault(a => a.EntityId == entry.CareLogId.ToString());
            if (last == null || ParseJson(last.Details) is not { ValueKind: JsonValueKind.Object } details) continue;
            // Thời điểm lấy theo giờ Việt Nam ghi trong Details, không theo AuditLog.CreatedAt
            if (details.TryGetProperty("Reason", out var reason) && details.TryGetProperty("EditedAt", out var at))
            {
                entry.EditReason = reason.GetString();
                entry.EditedAt = at.GetDateTime();
            }
        }
        return entries;
    }

    public static CareLogEntryDto ToEntryDto(CareLog log) => new()
    {
        CareLogId = log.CareLogId,
        ElderlyId = log.ElderlyId,
        CareType = log.CareType,
        Description = log.Description,
        Notes = log.Notes,
        Data = ParseJson(log.Data),
        PackageActivityId = log.PackageActivityId,
        IsInternal = log.IsInternal,
        RecordedAt = log.RecordedAt,
        StaffId = log.StaffId,
        StaffName = log.Staff?.FullName ?? string.Empty,
        JobTitle = "Nhân viên",
        Photos = log.CareLogPhotos.OrderBy(p => p.UploadedAt).Select(ToPhotoDto).ToList()
    };

    public static CareLogPhotoDto ToPhotoDto(CareLogPhoto photo) => new()
    {
        PhotoId = photo.CareLogPhotoId,
        CareLogId = photo.CareLogId,
        Url = photo.FileUrl,
        UploadedAt = photo.UploadedAt,
        MediaType = photo.MediaType,
        DurationSec = photo.DurationSec
    };

    public static IncidentDto ToIncidentDto(IncidentReport incident) => new()
    {
        IncidentId = incident.IncidentId,
        ElderlyId = incident.ElderlyId,
        ElderlyName = incident.Elderly?.FullName ?? string.Empty,
        IncidentType = incident.IncidentType,
        Severity = incident.Severity,
        Description = incident.Description,
        OccurredAt = incident.OccurredAt,
        ReportedAt = incident.ReportedAt,
        ReportedByName = incident.ReportedByNavigation?.FullName ?? string.Empty,
        Status = incident.Status,
        ResolutionNotes = incident.ResolutionNotes,
        ResolvedAt = incident.ResolvedAt,
        HandlingActions = incident.HandlingActions,
        HospitalName = incident.HospitalName,
        HospitalTransferAt = incident.HospitalTransferAt,
        HospitalEscort = incident.HospitalEscort,
        PhotoUrls = IncidentReportService.ParsePhotoUrls(incident.PhotoUrls),
        SupplyChargeAmount = incident.SupplyChargeAmount,
        IncidentDefinitionId = incident.IncidentDefinitionId,
        DefinitionCriteria = incident.IncidentDefinition?.Criteria,
        FirstAidGuide = incident.IncidentDefinition?.FirstAidGuide,
        RequiresDoctorDecision = incident.IncidentDefinition?.RequiresDoctorDecision ?? false,
        MedicalDecision = incident.MedicalDecision,
        MedicalDecisionLabel = MedicalDecisions.Label(incident.MedicalDecision),
        DecisionBy = incident.DecisionBy,
        DecisionByName = incident.DecisionByNavigation?.FullName,
        DecisionByPosition = incident.DecisionByNavigation?.StaffProfile?.Position,
        DecisionNotes = incident.DecisionNotes,
        DecisionAt = incident.DecisionAt
    };

    /// <summary>Danh sách vật tư đã dùng cho một sự cố (dùng chung cho Staff/Center và Family)</summary>
    public static IQueryable<IncidentSupplyUsageDto> SupplyUsageQuery(AppDbContext context, int incidentId) =>
        context.SupplyTransactions
            .AsNoTracking()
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
            });

    public static DoseDto ToDoseDto(MedicationRecord record) => new()
    {
        MedicationRecordId = record.MedicationRecordId,
        MedicationPlanId = record.MedicationPlanId,
        ElderlyId = record.MedicationPlan.ElderlyId,
        ElderlyName = record.MedicationPlan.Elderly?.FullName ?? string.Empty,
        MedicationName = record.MedicationPlan.MedicationName,
        Dosage = record.MedicationPlan.Dosage,
        Instructions = record.MedicationPlan.Instructions,
        ScheduledAt = record.ScheduledAt,
        Status = record.Status,
        StatusLabel = DoseStatuses.Label(record.Status),
        RecordedAt = record.RecordedAt,
        Notes = record.Notes,
        StaffName = record.Staff?.FullName ?? string.Empty
    };

    /// <summary>
    /// Thêm thông báo cho các thành viên gia đình nhận thông báo của cụ (chưa SaveChanges)
    /// </summary>
    public static async Task NotifyFamilyAsync(AppDbContext context, int elderlyId, string title, string message,
        string notificationType, string? relatedEntityType, int? relatedEntityId)
    {
        var userIds = await context.ElderlyFamilyRelationships
            .Where(r => r.ElderlyId == elderlyId && r.CanReceiveNotifications)
            .Select(r => r.FamilyMember.UserId)
            .Distinct()
            .ToListAsync();

        await AddNotificationsAsync(context, userIds, title, message, notificationType, relatedEntityType, relatedEntityId);
    }

    /// <summary>
    /// Thêm thông báo cho Quản lý trung tâm và Admin (role Center / CenterManager / Admin đang hoạt động) — chưa SaveChanges
    /// </summary>
    public static async Task NotifyManagersAsync(AppDbContext context, string title, string message,
        string notificationType, string? relatedEntityType, int? relatedEntityId)
    {
        var userIds = await context.Users
            .Where(u => u.IsActive && u.Roles.Any(r => r.RoleName == "Center" || r.RoleName == "CenterManager" || r.RoleName == "Admin"))
            .Select(u => u.UserId)
            .ToListAsync();

        await AddNotificationsAsync(context, userIds, title, message, notificationType, relatedEntityType, relatedEntityId);
    }

    /// <summary>
    /// Thêm cùng một thông báo cho danh sách người dùng (bỏ trùng) — chưa SaveChanges
    /// </summary>
    public static async Task AddNotificationsAsync(AppDbContext context, IEnumerable<int> userIds, string title, string message,
        string notificationType, string? relatedEntityType, int? relatedEntityId)
    {
        var now = VietnamTime.Now;
        foreach (var userId in userIds.Distinct())
        {
            await context.Notifications.AddAsync(new Notification
            {
                UserId = userId,
                Title = title,
                Message = message,
                NotificationType = notificationType,
                RelatedEntityType = relatedEntityType,
                RelatedEntityId = relatedEntityId,
                IsRead = false,
                CreatedAt = now
            });
        }
    }

    private static JsonElement? ParseJson(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;

        try
        {
            using var doc = JsonDocument.Parse(json);
            return doc.RootElement.Clone();
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
