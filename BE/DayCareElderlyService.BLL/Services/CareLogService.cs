using System.Globalization;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using System.Text.Unicode;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.CareLog;
using DayCareElderlyService.BLL.DTOs.Schedule;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

public class CareLogService : ICareLogService
{
    private readonly AppDbContext _context;
    private readonly IImageStorageService _imageStorage;

    private const int MaxPhotosPerEntry = 5;
    private const long MaxPhotoBytes = 5 * 1024 * 1024;
    private static readonly string[] PhotoExtensions = { ".jpg", ".jpeg", ".png", ".webp" };
    private static readonly string[] PhotoContentTypes = { "image/jpeg", "image/png", "image/webp" };

    // Video care log: staff quay ngắn gửi gia đình xem
    public const int MaxVideosPerEntry = 1;
    public const long MaxVideoBytes = 50 * 1024 * 1024;
    public const int MaxVideoSeconds = 60;
    private static readonly string[] VideoExtensions = { ".mp4", ".mov", ".webm", ".m4v" };
    private static readonly string[] VideoContentTypes = { "video/mp4", "video/quicktime", "video/webm", "video/x-m4v" };

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        Encoder = JavaScriptEncoder.Create(UnicodeRanges.All),
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public CareLogService(AppDbContext context, IImageStorageService imageStorage)
    {
        _context = context;
        _imageStorage = imageStorage;
    }

    // ===== Danh sách cụ & xem care log =====

    public async Task<ApiResponse<List<StaffElderlyTodayDto>>> GetTodayElderlyAsync(int userId)
    {
        var staff = await GetStaffAsync(userId);
        if (staff == null)
        {
            return ApiResponse<List<StaffElderlyTodayDto>>.Fail("Tài khoản chưa có hồ sơ nhân viên.");
        }

        var today = VietnamTime.Today;
        var (from, to) = VietnamTime.DayRange(today);

        var attendances = await _context.AttendanceRecords
            .Include(a => a.Elderly)
            .Where(a => a.AttendanceDate == today && a.CheckInAt != null
                     && a.Elderly.IsActive)
            .ToListAsync();

        // BR-33 / SR-39: staff chỉ thấy cụ được phân cho mình trong kế hoạch hôm nay
        var assigned = await GetVisibleElderlyIdsAsync(staff);
        if (assigned != null)
        {
            attendances = attendances.Where(a => assigned.Contains(a.ElderlyId)).ToList();
        }

        var elderlyIds = attendances.Select(a => a.ElderlyId).Distinct().ToList();
        var logs = await _context.CareLogs
            .Where(c => elderlyIds.Contains(c.ElderlyId) && c.RecordedAt >= from && c.RecordedAt < to)
            .Select(c => new { c.ElderlyId, c.CareType, c.RecordedAt })
            .ToListAsync();

        var writable = await GetAssignedElderlyIdsAsync(staff);
        var result = attendances
            .GroupBy(a => a.ElderlyId)
            .Select(g =>
            {
                var attendance = g.OrderBy(a => a.CheckInAt).First();
                var elderlyLogs = logs.Where(l => l.ElderlyId == g.Key).ToList();
                return new StaffElderlyTodayDto
                {
                    ElderlyId = g.Key,
                    CanWrite = writable == null || writable.Contains(g.Key),
                    FullName = attendance.Elderly.FullName,
                    DateOfBirth = attendance.Elderly.DateOfBirth,
                    Gender = attendance.Elderly.Gender,
                    MobilityStatus = attendance.Elderly.MobilityStatus,
                    Allergies = attendance.Elderly.Allergies,
                    CheckInAt = attendance.CheckInAt,
                    CheckOutAt = attendance.CheckOutAt,
                    EntryCount = elderlyLogs.Count,
                    LastRecordedAt = elderlyLogs.Count > 0 ? elderlyLogs.Max(l => l.RecordedAt) : null,
                    IsMedicalDone = elderlyLogs.Any(l => l.CareType == CareLogTypes.MedicalDone),
                    IsClosed = elderlyLogs.Any(l => l.CareType == CareLogTypes.Close)
                };
            })
            .OrderBy(e => e.FullName)
            .ToList();

        return ApiResponse<List<StaffElderlyTodayDto>>.Ok(result, "Lấy danh sách người cao tuổi hôm nay thành công.");
    }

    public async Task<ApiResponse<CareLogDayDto>> GetDayAsync(int userId, int elderlyId, DateOnly? date)
    {
        var staff = await GetStaffAsync(userId);
        if (staff == null)
        {
            return ApiResponse<CareLogDayDto>.Fail("Tài khoản chưa có hồ sơ nhân viên.");
        }

        var elderly = await GetElderlyInCenterAsync(staff, elderlyId);
        if (elderly == null)
        {
            return ApiResponse<CareLogDayDto>.Fail("Không tìm thấy người cao tuổi trong trung tâm của bạn.");
        }

        var assignedForView = await GetVisibleElderlyIdsAsync(staff);
        if (assignedForView != null && !assignedForView.Contains(elderlyId))
        {
            return ApiResponse<CareLogDayDto>.Fail(NotAssignedMessage);
        }

        var day = await CareLogShared.BuildDayAsync(_context, elderly, date ?? VietnamTime.Today, includeInternal: true);
        var writableForDay = await GetAssignedElderlyIdsAsync(staff);
        day.CanWrite = writableForDay == null || writableForDay.Contains(elderlyId);
        return ApiResponse<CareLogDayDto>.Ok(day, "Lấy care log thành công.");
    }

    public async Task<ApiResponse<List<AdditionalServiceCareDto>>> GetAdditionalServicesAsync(int userId, int elderlyId, DateOnly? date)
    {
        var (elderly, error) = await GetViewableAsync(userId, elderlyId);
        if (error != null) return ApiResponse<List<AdditionalServiceCareDto>>.Fail(error);
        var selectedDate = date ?? VietnamTime.Today;
        var services = await GetRegisteredAdditionalServicesAsync(elderlyId, selectedDate);
        var (from, to) = VietnamTime.DayRange(selectedDate);
        var logs = await _context.CareLogs.AsNoTracking()
            .Where(log => log.ElderlyId == elderlyId && log.CareType == "ADDON" && log.RecordedAt >= from && log.RecordedAt < to)
            .Select(log => new { log.CareLogId, log.RecordedAt, log.Notes, log.Data })
            .ToListAsync();
        var logged = logs.Select(log => new { Log = log, Id = ReadAddServiceId(log.Data) })
            .Where(item => item.Id.HasValue)
            .GroupBy(item => item.Id!.Value)
            .ToDictionary(group => group.Key, group => group.OrderBy(item => item.Log.RecordedAt).First().Log);

        var result = services.Select(service =>
        {
            logged.TryGetValue(service.AddServiceId, out var log);
            return new AdditionalServiceCareDto
            {
                AddServiceId = service.AddServiceId,
                ServiceCode = service.ServiceCode,
                ServiceName = service.ServiceName,
                RegistrationSource = service.RegistrationSource,
                IsRecorded = log != null,
                CareLogId = log?.CareLogId,
                RecordedAt = log?.RecordedAt,
                Notes = log?.Notes,
                PriceAmount = service.PriceAmount,
                PriceUnit = service.PriceUnit,
                PaymentStatus = log == null ? null : ReadPaymentStatus(log.Data, service.RegistrationSource == "Gói dịch vụ chính"),
                PaymentConfirmedAt = log == null ? null : ReadPaymentConfirmedAt(log.Data)
            };
        }).ToList();
        return ApiResponse<List<AdditionalServiceCareDto>>.Ok(result, "Lấy dịch vụ bổ sung cần ghi nhận thành công.");
    }

    public async Task<ApiResponse<CareLogEntryDto>> RecordAdditionalServiceAsync(int userId, int elderlyId, RecordAdditionalServiceCareDto dto)
    {
        var (staff, elderly, error) = await GetWritableAsync(userId, elderlyId);
        if (error != null) return ApiResponse<CareLogEntryDto>.Fail(error);

        var registeredService = (await GetRegisteredAdditionalServicesAsync(elderlyId, VietnamTime.Today))
            .FirstOrDefault(item => item.AddServiceId == dto.AddServiceId);
        var registrationSource = registeredService?.RegistrationSource == "Gói dịch vụ chính"
            ? "Gói dịch vụ chính"
            : "Nhân viên chọn tại trung tâm";
        var service = await _context.AddServices.AsNoTracking()
            .Where(item => item.AddServiceId == dto.AddServiceId && item.IsActive && item.Code != "SHUTTLE")
            .Select(item => new AdditionalServiceCareDto
            {
                AddServiceId = item.AddServiceId,
                ServiceCode = item.Code,
                ServiceName = item.ServiceName,
                RegistrationSource = registrationSource,
                PriceAmount = item.PriceAmount,
                PriceUnit = item.PriceUnit
            })
            .FirstOrDefaultAsync();
        if (service == null)
            return ApiResponse<CareLogEntryDto>.Fail("Dịch vụ không khả dụng trong danh mục của trung tâm.");

        var (from, to) = VietnamTime.DayRange(VietnamTime.Today);
        var existing = await _context.CareLogs.AsNoTracking()
            .Where(log => log.ElderlyId == elderlyId && log.CareType == "ADDON" && log.RecordedAt >= from && log.RecordedAt < to)
            .Select(log => log.Data)
            .ToListAsync();
        if (existing.Any(data => ReadAddServiceId(data) == dto.AddServiceId))
            return ApiResponse<CareLogEntryDto>.Fail("Dịch vụ này đã được ghi nhận hôm nay.");

        var log = NewLog(staff!, elderly!.ElderlyId, "ADDON", service.ServiceName,
            string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim(),
            JsonSerializer.Serialize(new { AddServiceId = service.AddServiceId, ServiceCode = service.ServiceCode, RegistrationSource = service.RegistrationSource, PriceAmount = service.PriceAmount, PriceUnit = service.PriceUnit, PaymentStatus = service.RegistrationSource == "Gói dịch vụ chính" ? "Included" : "Pending" }), false);
        await _context.CareLogs.AddAsync(log);
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "RECORD_ADDITIONAL_SERVICE_CARE", nameof(CareLog), log.CareLogId.ToString(), new
        {
            ElderlyId = elderlyId,
            service.AddServiceId,
            service.ServiceCode,
            service.RegistrationSource
        });
        return ApiResponse<CareLogEntryDto>.Ok(CareLogShared.ToEntryDto(log), "Đã ghi nhận dịch vụ bổ sung.");
    }

    public async Task<ApiResponse<AdditionalServiceCareDto>> ConfirmAdditionalServicePaymentAsync(int userId, int careLogId, ConfirmAdditionalServicePaymentDto dto)
    {
        var log = await _context.CareLogs.FirstOrDefaultAsync(item => item.CareLogId == careLogId && item.StaffId == userId && item.CareType == "ADDON");
        if (log == null) return ApiResponse<AdditionalServiceCareDto>.Fail("Không tìm thấy dịch vụ do bạn ghi nhận.");
        var serviceId = ReadAddServiceId(log.Data);
        if (!serviceId.HasValue) return ApiResponse<AdditionalServiceCareDto>.Fail("Dữ liệu dịch vụ không hợp lệ.");
        JsonObject data;
        try { data = JsonNode.Parse(string.IsNullOrWhiteSpace(log.Data) ? "{}" : log.Data) as JsonObject ?? new JsonObject(); }
        catch (JsonException) { return ApiResponse<AdditionalServiceCareDto>.Fail("Không đọc được dữ liệu dịch vụ."); }
        if (ReadPaymentStatus(log.Data) == "Included" || ReadString(data, "RegistrationSource") == "Gói dịch vụ chính") return ApiResponse<AdditionalServiceCareDto>.Fail("Dịch vụ này đã nằm trong hóa đơn gói, không cần thu riêng.");
        if (ReadPaymentStatus(log.Data) == "Paid") return ApiResponse<AdditionalServiceCareDto>.Fail("Khoản dịch vụ này đã được xác nhận thanh toán.");

        var confirmedAt = VietnamTime.Now;
        data["PaymentStatus"] = "Paid";
        data["PaymentConfirmedAt"] = confirmedAt;
        data["PaymentConfirmedBy"] = userId;
        data["PaymentNote"] = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();
        log.Data = data.ToJsonString();
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "CONFIRM_ADDITIONAL_SERVICE_PAYMENT", nameof(CareLog), log.CareLogId.ToString(), new { log.ElderlyId, AddServiceId = serviceId.Value, log.CareLogId, confirmedAt, Note = dto.Notes });

        var service = await _context.AddServices.AsNoTracking().FirstOrDefaultAsync(item => item.AddServiceId == serviceId.Value);
        return ApiResponse<AdditionalServiceCareDto>.Ok(new AdditionalServiceCareDto
        {
            AddServiceId = serviceId.Value, ServiceCode = service?.Code ?? string.Empty, ServiceName = service?.ServiceName ?? log.Description,
            IsRecorded = true, CareLogId = log.CareLogId, RecordedAt = log.RecordedAt, Notes = log.Notes,
            PriceAmount = ReadDecimal(data, "PriceAmount") ?? service?.PriceAmount ?? 0,
            PriceUnit = ReadString(data, "PriceUnit") ?? service?.PriceUnit ?? string.Empty,
            PaymentStatus = "Paid", PaymentConfirmedAt = confirmedAt
        }, "Đã xác nhận đã thu tiền dịch vụ bổ sung.");
    }

    private static decimal? ReadDecimal(JsonObject data, string key) => decimal.TryParse(data[key]?.ToString(), out var value) ? value : null;
    private static string? ReadString(JsonObject data, string key) => data[key]?.ToString();
    private static decimal? ReadDecimal(string? data, string key)
    {
        try { return JsonNode.Parse(string.IsNullOrWhiteSpace(data) ? "{}" : data) is JsonObject obj ? ReadDecimal(obj, key) : null; }
        catch (JsonException) { return null; }
    }
    private static string? ReadString(string? data, string key)
    {
        try { return JsonNode.Parse(string.IsNullOrWhiteSpace(data) ? "{}" : data) is JsonObject obj ? ReadString(obj, key) : null; }
        catch (JsonException) { return null; }
    }

    private sealed class RegisteredAdditionalServiceLine
    {
        public int AddServiceId { get; set; }
        public string? ServiceCode { get; set; }
        public string ServiceName { get; set; } = string.Empty;
    }

    private sealed class ExistingAdditionalServiceLogData
    {
        public int AddServiceId { get; set; }
        public string? PaymentStatus { get; set; }
        public DateTime? PaymentConfirmedAt { get; set; }
    }

    private static int? ReadAddServiceId(string? data)
    {
        if (string.IsNullOrWhiteSpace(data)) return null;
        try { return JsonSerializer.Deserialize<ExistingAdditionalServiceLogData>(data)?.AddServiceId; }
        catch (JsonException) { return null; }
    }

    private static string ReadPaymentStatus(string? data, bool includedInPackage = false)
    {
        var fallback = includedInPackage ? "Included" : "Pending";
        if (string.IsNullOrWhiteSpace(data)) return fallback;
        try { return JsonSerializer.Deserialize<ExistingAdditionalServiceLogData>(data)?.PaymentStatus ?? fallback; }
        catch (JsonException) { return fallback; }
    }

    private static DateTime? ReadPaymentConfirmedAt(string? data)
    {
        if (string.IsNullOrWhiteSpace(data)) return null;
        try { return JsonSerializer.Deserialize<ExistingAdditionalServiceLogData>(data)?.PaymentConfirmedAt; }
        catch (JsonException) { return null; }
    }

    private async Task<List<AdditionalServiceCareDto>> GetRegisteredAdditionalServicesAsync(int elderlyId, DateOnly date)
    {
        var registrations = await _context.ServiceRegistrations.AsNoTracking()
            .Where(registration => registration.ElderlyId == elderlyId && registration.Status == "Confirmed"
                && registration.StartDate <= date && (!registration.EndDate.HasValue || registration.EndDate.Value >= date)
                && registration.AdditionalServicesJson != null)
            .Select(registration => new { registration.AdditionalServicesJson, registration.SelectedDatesJson })
            .ToListAsync();
        var serviceCatalog = await _context.AddServices.AsNoTracking()
            .Where(service => service.IsActive)
            .Select(service => new { service.AddServiceId, service.Code, service.ServiceName, service.PriceAmount, service.PriceUnit })
            .ToListAsync();
        var byId = serviceCatalog.ToDictionary(service => service.AddServiceId);
        var byName = serviceCatalog.ToDictionary(service => service.ServiceName, StringComparer.OrdinalIgnoreCase);
        var result = new Dictionary<int, AdditionalServiceCareDto>();

        foreach (var registration in registrations)
        {
            if (!string.IsNullOrWhiteSpace(registration.SelectedDatesJson))
            {
                try
                {
                    var selectedDays = JsonSerializer.Deserialize<List<string>>(registration.SelectedDatesJson) ?? new List<string>();
                    if (selectedDays.Count > 0 && !selectedDays.Contains(date.ToString("yyyy-MM-dd"))) continue;
                }
                catch (JsonException) { }
            }
            try
            {
                var lines = JsonSerializer.Deserialize<List<RegisteredAdditionalServiceLine>>(registration.AdditionalServicesJson!) ?? new();
                foreach (var line in lines)
                {
                    var code = line.ServiceCode;
                    var id = line.AddServiceId;
                    if (id > 0 && byId.TryGetValue(id, out var catalogItem)) code ??= catalogItem.Code;
                    else if (byName.TryGetValue(line.ServiceName, out catalogItem)) id = catalogItem.AddServiceId;
                    if (id <= 0 || string.Equals(code, "SHUTTLE", StringComparison.OrdinalIgnoreCase)) continue;
                    result[id] = new AdditionalServiceCareDto
                    {
                        AddServiceId = id,
                        ServiceCode = code ?? string.Empty,
                        ServiceName = line.ServiceName,
                        RegistrationSource = "Gói dịch vụ chính",
                        PriceAmount = byId.TryGetValue(id, out var catalog) ? catalog.PriceAmount : 0,
                        PriceUnit = byId.TryGetValue(id, out catalog) ? catalog.PriceUnit : string.Empty
                    };
                }
            }
            catch (JsonException) { }
        }

        var approved = await _context.AddServiceRegistrations.AsNoTracking()
            .Where(registration => registration.ElderlyId == elderlyId && registration.Status == "Approved" && registration.AddService.Code != "SHUTTLE")
            .Select(registration => new { registration.AddServiceId, registration.AddService.Code, registration.AddService.ServiceName, registration.AddService.PriceAmount, registration.AddService.PriceUnit })
            .ToListAsync();
        foreach (var service in approved)
        {
            result[service.AddServiceId] = new AdditionalServiceCareDto
            {
                AddServiceId = service.AddServiceId,
                ServiceCode = service.Code,
                ServiceName = service.ServiceName,
                RegistrationSource = "Dịch vụ đã được trung tâm xác nhận",
                PriceAmount = service.PriceAmount,
                PriceUnit = service.PriceUnit
            };
        }
        foreach (var service in serviceCatalog.Where(item => !string.Equals(item.Code, "SHUTTLE", StringComparison.OrdinalIgnoreCase)))
        {
            if (result.ContainsKey(service.AddServiceId)) continue;
            result[service.AddServiceId] = new AdditionalServiceCareDto
            {
                AddServiceId = service.AddServiceId,
                ServiceCode = service.Code,
                ServiceName = service.ServiceName,
                RegistrationSource = "Danh mục dịch vụ trung tâm",
                PriceAmount = service.PriceAmount,
                PriceUnit = service.PriceUnit
            };
        }

        var (dayStart, dayEnd) = VietnamTime.DayRange(date);
        var serviceLogs = await _context.CareLogs.AsNoTracking()
            .Where(item => item.ElderlyId == elderlyId && item.CareType == "ADDON" && item.RecordedAt >= dayStart && item.RecordedAt < dayEnd)
            .Select(item => new { item.CareLogId, item.RecordedAt, item.Notes, item.Description, item.Data })
            .ToListAsync();
        foreach (var log in serviceLogs)
        {
            var id = ReadAddServiceId(log.Data);
            if (!id.HasValue || result.ContainsKey(id.Value)) continue;
            result[id.Value] = new AdditionalServiceCareDto
            {
                AddServiceId = id.Value,
                ServiceName = log.Description,
                RegistrationSource = "Lịch sử dịch vụ tại trung tâm",
                IsRecorded = true,
                CareLogId = log.CareLogId,
                RecordedAt = log.RecordedAt,
                Notes = log.Notes,
                PriceAmount = ReadDecimal(log.Data, "PriceAmount") ?? 0,
                PriceUnit = ReadString(log.Data, "PriceUnit") ?? string.Empty,
                PaymentStatus = ReadPaymentStatus(log.Data),
                PaymentConfirmedAt = ReadPaymentConfirmedAt(log.Data)
            };
        }
        return result.Values.OrderBy(service => service.ServiceName).ToList();
    }

    // ===== Việc làm hôm nay: hoạt động trong lịch -> các cụ mình phụ trách =====

    public async Task<ApiResponse<List<TodayActivityDto>>> GetTodayActivitiesAsync(int userId)
    {
        var staff = await GetStaffAsync(userId);
        if (staff == null)
        {
            return ApiResponse<List<TodayActivityDto>>.Fail("Tài khoản chưa có hồ sơ nhân viên.");
        }

        var today = VietnamTime.Today;
        var checkedIn = (await _context.AttendanceRecords.AsNoTracking()
            .Where(a => a.AttendanceDate == today && a.CheckInAt != null)
            .Select(a => a.ElderlyId)
            .ToListAsync()).ToHashSet();
        // Chỉ cụ được GHI (phân công hôm nay); Admin không giới hạn thì lấy cụ đã check-in
        var ids = (await GetAssignedElderlyIdsAsync(staff) ?? checkedIn).ToList();

        var elderlyList = await _context.ElderlyMembers.AsNoTracking()
            .Where(e => ids.Contains(e.ElderlyId) && e.IsActive)
            .OrderBy(e => e.FullName)
            .ToListAsync();
        var (from, to) = VietnamTime.DayRange(today);
        var closed = (await _context.CareLogs.AsNoTracking()
            .Where(c => ids.Contains(c.ElderlyId) && c.CareType == CareLogTypes.Close && c.RecordedAt >= from && c.RecordedAt < to)
            .Select(c => c.ElderlyId)
            .ToListAsync()).ToHashSet();

        var rows = new List<(ScheduleItemDto Item, ElderlyMember Elderly)>();
        foreach (var elderly in elderlyList)
        {
            var day = await CareLogSchedule.BuildDayAsync(_context, elderly, today, includeInternal: true);
            rows.AddRange(day.Items.Select(item => (item, elderly)));
        }

        var result = rows
            .GroupBy(r => (r.Item.StartTime, r.Item.EndTime, r.Item.ActivityName, r.Item.CareType))
            .OrderBy(g => g.Key.StartTime).ThenBy(g => g.Key.ActivityName)
            .Select(g => new TodayActivityDto
            {
                StartTime = g.Key.StartTime,
                EndTime = g.Key.EndTime,
                ActivityName = g.Key.ActivityName,
                CareType = g.Key.CareType,
                Elderly = g.Select(r => new TodayActivityElderlyDto
                {
                    ElderlyId = r.Elderly.ElderlyId,
                    FullName = r.Elderly.FullName,
                    Allergies = r.Elderly.Allergies,
                    PackageActivityId = r.Item.PackageActivityId,
                    Status = r.Item.Status,
                    CheckedIn = checkedIn.Contains(r.Elderly.ElderlyId),
                    IsClosed = closed.Contains(r.Elderly.ElderlyId),
                    RecordedAt = r.Item.RecordedAt,
                    Note = r.Item.Note
                }).ToList()
            })
            .ToList();

        return ApiResponse<List<TodayActivityDto>>.Ok(result, "Lấy việc làm hôm nay thành công.");
    }

    // ===== Lịch hoạt động theo gói =====

    public async Task<ApiResponse<ScheduleDayDto>> GetScheduleAsync(int userId, int elderlyId, DateOnly? date)
    {
        var (elderly, error) = await GetViewableAsync(userId, elderlyId);
        if (error != null)
        {
            return ApiResponse<ScheduleDayDto>.Fail(error);
        }

        var schedule = await CareLogSchedule.BuildDayAsync(_context, elderly!, date ?? VietnamTime.Today, includeInternal: true);
        return ApiResponse<ScheduleDayDto>.Ok(schedule, schedule.PackageId == null
            ? "Cụ chưa có gói dịch vụ còn hiệu lực trong ngày này."
            : "Lấy lịch hoạt động thành công.");
    }

    public async Task<ApiResponse<ScheduleWeekDto>> GetScheduleWeekAsync(int userId, int elderlyId, DateOnly? date)
    {
        var (elderly, error) = await GetViewableAsync(userId, elderlyId);
        if (error != null)
        {
            return ApiResponse<ScheduleWeekDto>.Fail(error);
        }

        var week = await CareLogSchedule.BuildWeekAsync(_context, elderly!, date ?? VietnamTime.Today);
        return ApiResponse<ScheduleWeekDto>.Ok(week, "Lấy tổng kết tuần thành công.");
    }

    /// <summary>Staff xem được cụ: cùng trung tâm và (trừ Admin) được phân công hôm nay.</summary>
    private async Task<(ElderlyMember? Elderly, string? Error)> GetViewableAsync(int userId, int elderlyId)
    {
        var staff = await GetStaffAsync(userId);
        if (staff == null)
        {
            return (null, "Tài khoản chưa có hồ sơ nhân viên.");
        }

        var elderly = await GetElderlyInCenterAsync(staff, elderlyId);
        if (elderly == null)
        {
            return (null, "Không tìm thấy người cao tuổi trong trung tâm của bạn.");
        }

        var assigned = await GetVisibleElderlyIdsAsync(staff);
        return assigned != null && !assigned.Contains(elderlyId) ? (null, NotAssignedMessage) : (elderly, null);
    }

    // ===== Ghi care log =====

    public async Task<ApiResponse<CareLogEntryDto>> AddEntryAsync(int userId, int elderlyId, CreateCareLogEntryDto dto)
    {
        var careType = dto.CareType.Trim().ToUpperInvariant();
        var isSkip = careType == CareLogTypes.Skip;
        if (!CareLogTypes.Manual.Contains(careType) && !isSkip)
        {
            return ApiResponse<CareLogEntryDto>.Fail(
                $"Loại mục không hợp lệ. Chọn một trong: {string.Join(", ", CareLogTypes.Manual)}.",
                ErrorCodes.Validation);
        }
        if (isSkip && dto.PackageActivityId == null)
        {
            return ApiResponse<CareLogEntryDto>.Fail(
                "Bỏ qua hoạt động cần chọn hoạt động trong lịch.", ErrorCodes.Validation);
        }

        var (staff, elderly, error) = await GetWritableAsync(userId, elderlyId);
        if (error != null)
        {
            return ApiResponse<CareLogEntryDto>.Fail(error, ErrorCodeOf(error));
        }

        if (dto.PackageActivityId != null)
        {
            var linkError = await CareLogSchedule.ValidateLinkAsync(_context, elderly!, dto.PackageActivityId.Value, careType);
            if (linkError != null)
            {
                return ApiResponse<CareLogEntryDto>.Fail(linkError, ErrorCodes.BusinessRule);
            }
        }

        var log = NewLog(staff!, elderly!.ElderlyId, careType, dto.Description.Trim(), dto.Notes, ToJson(dto.Data), dto.IsInternal);
        log.PackageActivityId = dto.PackageActivityId;
        await _context.CareLogs.AddAsync(log);
        // Báo gia đình khi staff ghi nhật ký (trừ ghi chú nội bộ)
        if (!dto.IsInternal)
        {
            var title = isSkip ? $"Hoạt động của {elderly.FullName} được bỏ qua" : $"Nhật ký mới của {elderly.FullName}";
            var body = dto.Description.Trim();
            if (body.Length > 160) body = body[..160] + "…";
            await CareLogShared.NotifyFamilyAsync(_context, elderly.ElderlyId, title, body, "CareLog", nameof(CareLog), null);
        }
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, isSkip ? "SKIP_SCHEDULED_ACTIVITY" : "CREATE_CARE_LOG", nameof(CareLog), log.CareLogId.ToString(), new
        {
            ElderlyId = elderlyId,
            CareType = careType,
            dto.PackageActivityId,
            dto.IsInternal
        });

        return ApiResponse<CareLogEntryDto>.Ok(CareLogShared.ToEntryDto(log), "Ghi care log thành công.");
    }

    /// <summary>
    /// Staff sửa nội dung mục nhật ký do chính mình ghi trong hôm nay (trước khi chốt ngày).
    /// Không sửa loại mục, chỉ số, thuốc hay mục xác nhận / chốt ngày.
    /// </summary>
    public async Task<ApiResponse<CareLogEntryDto>> UpdateEntryAsync(int userId, int careLogId, UpdateCareLogEntryDto dto)
    {
        var log = await CareLogShared.CareLogQuery(_context).FirstOrDefaultAsync(c => c.CareLogId == careLogId);
        if (log == null)
        {
            return ApiResponse<CareLogEntryDto>.Fail("Không tìm thấy mục care log.");
        }

        if (log.StaffId != userId)
        {
            return ApiResponse<CareLogEntryDto>.Fail("Chỉ sửa được mục nhật ký do chính bạn ghi.");
        }

        var reasonError = CareLogEditRules.CheckReason(dto.Reason);
        if (reasonError != null)
        {
            return ApiResponse<CareLogEntryDto>.Fail(reasonError);
        }

        if (!CareLogEditRules.IsEditableType(log.CareType))
        {
            return ApiResponse<CareLogEntryDto>.Fail("Không sửa được mục chỉ số, thuốc hoặc xác nhận / chốt ngày.");
        }

        if (DateOnly.FromDateTime(log.RecordedAt) != VietnamTime.Today)
        {
            return ApiResponse<CareLogEntryDto>.Fail("Chỉ sửa được mục care log của hôm nay.");
        }

        // Cùng điều kiện như khi ghi: được phân công, đã check-in, chưa chốt ngày
        var (_, _, error) = await GetWritableAsync(userId, log.ElderlyId);
        if (error != null)
        {
            return ApiResponse<CareLogEntryDto>.Fail(error);
        }

        var before = new { log.Description, log.Notes, log.IsInternal };
        log.Description = dto.Description.Trim();
        log.Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();
        log.IsInternal = dto.IsInternal;
        var editedAt = VietnamTime.Now;
        var reason = dto.Reason.Trim();
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "UPDATE_CARE_LOG", nameof(CareLog), log.CareLogId.ToString(), new
        {
            log.ElderlyId,
            Before = before,
            After = new { log.Description, log.Notes, log.IsInternal },
            Reason = reason,
            EditedAt = editedAt
        });

        var result = CareLogShared.ToEntryDto(log);
        result.EditedAt = editedAt;
        result.EditReason = reason;
        return ApiResponse<CareLogEntryDto>.Ok(result, "Đã cập nhật mục nhật ký.");
    }

    // ===== Ảnh =====

    public async Task<ApiResponse<List<CareLogPhotoDto>>> AddPhotosAsync(int userId, int careLogId, List<PhotoUploadFile> files, string? reason = null)
    {
        if (files.Count == 0)
        {
            return ApiResponse<List<CareLogPhotoDto>>.Fail("Vui lòng chọn ít nhất một ảnh.");
        }

        foreach (var file in files)
        {
            var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!PhotoExtensions.Contains(extension) || !PhotoContentTypes.Contains(file.ContentType.ToLowerInvariant()))
            {
                return ApiResponse<List<CareLogPhotoDto>>.Fail($"Ảnh \"{file.FileName}\" không hợp lệ. Chỉ nhận jpg, png, webp.");
            }
            if (file.Length == 0 || file.Length > MaxPhotoBytes)
            {
                return ApiResponse<List<CareLogPhotoDto>>.Fail($"Ảnh \"{file.FileName}\" phải lớn hơn 0 và tối đa 5MB.");
            }
        }

        await CareLogSchema.EnsureColumnsAsync(_context);
        var log = await _context.CareLogs
            .Include(c => c.CareLogPhotos)
            .FirstOrDefaultAsync(c => c.CareLogId == careLogId);
        if (log == null)
        {
            return ApiResponse<List<CareLogPhotoDto>>.Fail("Không tìm thấy mục care log.");
        }

        if (log.CareType == CareLogTypes.MedicalDone || log.CareType == CareLogTypes.Close)
        {
            return ApiResponse<List<CareLogPhotoDto>>.Fail("Không đính kèm ảnh cho mục xác nhận / chốt ngày.");
        }

        if (DateOnly.FromDateTime(log.RecordedAt) != VietnamTime.Today)
        {
            return ApiResponse<List<CareLogPhotoDto>>.Fail("Chỉ đính kèm ảnh cho mục care log hôm nay.");
        }

        var (_, _, error) = await GetWritableAsync(userId, log.ElderlyId);
        error ??= CareLogEditRules.CheckAttach(userId, log.StaffId, log.CareType, log.RecordedAt, VietnamTime.Now, reason);
        if (error != null)
        {
            return ApiResponse<List<CareLogPhotoDto>>.Fail(error);
        }

        var imageCount = log.CareLogPhotos.Count(p => p.MediaType != "Video");
        if (imageCount + files.Count > MaxPhotosPerEntry)
        {
            return ApiResponse<List<CareLogPhotoDto>>.Fail(
                $"Mỗi mục tối đa {MaxPhotosPerEntry} ảnh (đã có {imageCount}).");
        }

        if (!_imageStorage.IsConfigured)
        {
            return ApiResponse<List<CareLogPhotoDto>>.Fail("Máy chủ chưa cấu hình Cloudinary, chưa thể tải ảnh.");
        }

        // Upload lần lượt; lỗi giữa chừng thì xoá các ảnh đã lên Cloudinary
        var photos = new List<CareLogPhoto>();
        try
        {
            foreach (var file in files)
            {
                var publicId = _imageStorage.CareLogPhotoPublicId(Random.Shared.Next(100000, 999999));
                var url = await _imageStorage.UploadAsync(file.Content, file.FileName, publicId);
                photos.Add(new CareLogPhoto
                {
                    CareLogId = log.CareLogId,
                    FileUrl = url,
                    UploadedAt = VietnamTime.Now,
                    MediaType = "Image",
                    PublicId = publicId
                });
            }
        }
        catch (InvalidOperationException ex)
        {
            foreach (var photo in photos)
            {
                await _imageStorage.DeleteAsync(photo.PublicId!);
            }
            return ApiResponse<List<CareLogPhotoDto>>.Fail(ex.Message);
        }

        await _context.CareLogPhotos.AddRangeAsync(photos);
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "UPLOAD_CARE_LOG_PHOTOS", nameof(CareLog), log.CareLogId.ToString(), new
        {
            PhotoCount = photos.Count,
            Reason = reason?.Trim()
        });

        return ApiResponse<List<CareLogPhotoDto>>.Ok(photos.Select(CareLogShared.ToPhotoDto).ToList(), "Tải ảnh thành công.");
    }

    public async Task<ApiResponse<bool>> DeletePhotoAsync(int userId, int photoId, string? reason = null)
    {
        await CareLogSchema.EnsureColumnsAsync(_context);
        var photo = await _context.CareLogPhotos
            .Include(p => p.CareLog)
            .FirstOrDefaultAsync(p => p.CareLogPhotoId == photoId);
        if (photo == null)
        {
            return ApiResponse<bool>.Fail("Không tìm thấy ảnh.");
        }

        if (DateOnly.FromDateTime(photo.CareLog.RecordedAt) != VietnamTime.Today)
        {
            return ApiResponse<bool>.Fail("Chỉ xoá được ảnh của care log hôm nay.");
        }

        var (_, _, error) = await GetWritableAsync(userId, photo.CareLog.ElderlyId);
        error ??= CareLogEditRules.CheckRemove(userId, photo.CareLog.StaffId, photo.CareLog.CareType, reason);
        if (error != null)
        {
            return ApiResponse<bool>.Fail(error);
        }

        _context.CareLogPhotos.Remove(photo);
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "DELETE_CARE_LOG_PHOTO", nameof(CareLogPhoto), photoId.ToString(), new
        {
            CareLogId = photo.CareLogId,
            Reason = reason?.Trim()
        });
        // Ảnh cũ chưa lưu PublicId thì giữ cách tính cũ
        var publicId = photo.PublicId ?? _imageStorage.CareLogPhotoPublicId(photo.CareLogPhotoId);
        if (photo.MediaType == "Video")
            await _imageStorage.DeleteVideoAsync(publicId);
        else
            await _imageStorage.DeleteAsync(publicId);

        return ApiResponse<bool>.Ok(true, photo.MediaType == "Video" ? "Xoá video thành công." : "Xoá ảnh thành công.");
    }

    // ===== Video =====

    public async Task<ApiResponse<CareLogPhotoDto>> AddVideoAsync(int userId, int careLogId, PhotoUploadFile file, string? reason = null)
    {
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!VideoExtensions.Contains(extension) || !VideoContentTypes.Contains(file.ContentType.ToLowerInvariant()))
        {
            return ApiResponse<CareLogPhotoDto>.Fail($"Video \"{file.FileName}\" không hợp lệ. Chỉ nhận mp4, mov, webm.");
        }
        if (file.Length == 0 || file.Length > MaxVideoBytes)
        {
            return ApiResponse<CareLogPhotoDto>.Fail($"Video phải lớn hơn 0 và tối đa {MaxVideoBytes / (1024 * 1024)}MB.");
        }

        await CareLogSchema.EnsureColumnsAsync(_context);
        var log = await _context.CareLogs
            .Include(c => c.CareLogPhotos)
            .FirstOrDefaultAsync(c => c.CareLogId == careLogId);
        if (log == null)
        {
            return ApiResponse<CareLogPhotoDto>.Fail("Không tìm thấy mục care log.");
        }

        if (log.CareType == CareLogTypes.MedicalDone || log.CareType == CareLogTypes.Close)
        {
            return ApiResponse<CareLogPhotoDto>.Fail("Không đính kèm video cho mục xác nhận / chốt ngày.");
        }

        if (DateOnly.FromDateTime(log.RecordedAt) != VietnamTime.Today)
        {
            return ApiResponse<CareLogPhotoDto>.Fail("Chỉ đính kèm video cho mục care log hôm nay.");
        }

        var (_, _, error) = await GetWritableAsync(userId, log.ElderlyId);
        error ??= CareLogEditRules.CheckAttach(userId, log.StaffId, log.CareType, log.RecordedAt, VietnamTime.Now, reason);
        if (error != null)
        {
            return ApiResponse<CareLogPhotoDto>.Fail(error);
        }

        if (log.CareLogPhotos.Count(p => p.MediaType == "Video") >= MaxVideosPerEntry)
        {
            return ApiResponse<CareLogPhotoDto>.Fail($"Mỗi mục tối đa {MaxVideosPerEntry} video. Hãy xoá video cũ trước.");
        }

        if (!_imageStorage.IsConfigured)
        {
            return ApiResponse<CareLogPhotoDto>.Fail("Máy chủ chưa cấu hình Cloudinary, chưa thể tải video.");
        }

        var publicId = $"{_imageStorage.CareLogPhotoPublicId(Random.Shared.Next(100000, 999999))}-video";
        string url;
        double duration;
        try
        {
            (url, duration) = await _imageStorage.UploadVideoAsync(file.Content, file.FileName, publicId);
        }
        catch (InvalidOperationException ex)
        {
            return ApiResponse<CareLogPhotoDto>.Fail(ex.Message);
        }

        // Thời lượng đọc từ Cloudinary (không tin số liệu từ trình duyệt)
        if (duration > MaxVideoSeconds + 1)
        {
            await _imageStorage.DeleteVideoAsync(publicId);
            return ApiResponse<CareLogPhotoDto>.Fail($"Video dài {Math.Round(duration)} giây, tối đa {MaxVideoSeconds} giây.");
        }

        var video = new CareLogPhoto
        {
            CareLogId = log.CareLogId,
            FileUrl = url,
            UploadedAt = VietnamTime.Now,
            MediaType = "Video",
            DurationSec = (int)Math.Round(duration),
            PublicId = publicId
        };
        await _context.CareLogPhotos.AddAsync(video);
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "UPLOAD_CARE_LOG_VIDEO", nameof(CareLog), log.CareLogId.ToString(), new
        {
            video.CareLogPhotoId,
            video.DurationSec,
            Reason = reason?.Trim()
        });

        return ApiResponse<CareLogPhotoDto>.Ok(CareLogShared.ToPhotoDto(video), "Tải video thành công.");
    }

    public async Task<ApiResponse<VitalsResultDto>> RecordVitalsAsync(int userId, int elderlyId, RecordVitalsDto dto)
    {
        if (dto.SystolicBp == null && dto.DiastolicBp == null && dto.HeartRate == null
            && dto.SpO2 == null && dto.Temperature == null && dto.BloodGlucose == null)
        {
            return ApiResponse<VitalsResultDto>.Fail("Vui lòng nhập ít nhất một chỉ số.");
        }

        var (staff, elderly, error) = await GetWritableAsync(userId, elderlyId);
        if (error != null)
        {
            return ApiResponse<VitalsResultDto>.Fail(error);
        }

        if (dto.PackageActivityId != null)
        {
            var linkError = await CareLogSchedule.ValidateLinkAsync(_context, elderly!, dto.PackageActivityId.Value, CareLogTypes.Vitals);
            if (linkError != null)
            {
                return ApiResponse<VitalsResultDto>.Fail(linkError);
            }
        }

        var (warnings, severity) = CheckVitals(dto);
        var data = JsonSerializer.Serialize(new
        {
            dto.SystolicBp,
            dto.DiastolicBp,
            dto.HeartRate,
            dto.SpO2,
            dto.Temperature,
            dto.BloodGlucose,
            Warnings = warnings.Count > 0 ? warnings : null,
            Severity = severity
        }, JsonOptions);

        var log = NewLog(staff!, elderly!.ElderlyId, CareLogTypes.Vitals, DescribeVitals(dto), dto.Notes, data, false);
        log.PackageActivityId = dto.PackageActivityId;
        if (dto.SystolicBp.HasValue || dto.DiastolicBp.HasValue)
        {
            log.BloodPressure = $"{dto.SystolicBp?.ToString() ?? "?"}/{dto.DiastolicBp?.ToString() ?? "?"}";
        }
        if (dto.BloodGlucose.HasValue)
        {
            log.BloodGlucose = dto.BloodGlucose.Value;
        }
        await _context.CareLogs.AddAsync(log);

        IncidentReport? incident = null;
        if (severity != null)
        {
            incident = new IncidentReport
            {
                ElderlyId = elderly.ElderlyId,
                ReportedBy = staff!.UserId,
                IncidentType = IncidentTypes.VitalsAlert,
                Severity = severity,
                Description = "Chỉ số vượt ngưỡng: " + string.Join("; ", warnings),
                OccurredAt = log.RecordedAt,
                ReportedAt = log.RecordedAt,
                Status = IncidentStatuses.Open
            };
            await _context.IncidentReports.AddAsync(incident);

            await CareLogShared.NotifyFamilyAsync(_context, elderly.ElderlyId,
                $"Cảnh báo chỉ số của {elderly.FullName}",
                string.Join("; ", warnings),
                "Vitals", nameof(IncidentReport), incident.IncidentId);
        }
        else
        {
            // Chỉ số bình thường: vẫn báo gia đình biết staff đã đo
            await CareLogShared.NotifyFamilyAsync(_context, elderly.ElderlyId,
                $"Đã đo chỉ số cho {elderly.FullName}",
                $"{DescribeVitals(dto)}. Các chỉ số đều bình thường.",
                "VitalsOk", nameof(CareLog), log.CareLogId);
        }

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "RECORD_VITALS", nameof(CareLog), log.CareLogId.ToString(), new
        {
            ElderlyId = elderlyId,
            HasWarnings = warnings.Count > 0,
            WarningCount = warnings.Count,
            IncidentId = incident?.IncidentId
        });

        var result = new VitalsResultDto
        {
            Entry = CareLogShared.ToEntryDto(log),
            Warnings = warnings,
            Severity = severity,
            IncidentId = incident?.IncidentId
        };
        var message = severity == null ? "Ghi chỉ số thành công." : "Ghi chỉ số thành công. Có chỉ số vượt ngưỡng, đã tạo cảnh báo.";
        return ApiResponse<VitalsResultDto>.Ok(result, message);
    }

    // ===== Thuốc =====

    public async Task<ApiResponse<List<DoseDto>>> GetTodayDosesAsync(int userId, string? status = null)
    {
        var staff = await GetStaffAsync(userId);
        if (staff == null)
        {
            return ApiResponse<List<DoseDto>>.Fail("Tài khoản chưa có hồ sơ nhân viên.");
        }

        var (from, to) = VietnamTime.DayRange(VietnamTime.Today);
        var query = CareLogShared.DoseQuery(_context)
            .Where(r => r.ScheduledAt >= from && r.ScheduledAt < to);

        // BR-33: chỉ liều thuốc của các cụ được phân cho staff hôm nay
        var assignedDoses = await GetVisibleElderlyIdsAsync(staff);
        if (assignedDoses != null)
        {
            query = query.Where(r => assignedDoses.Contains(r.MedicationPlan.ElderlyId));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            var normalized = NormalizeStatus(status, DoseStatuses.Pending, DoseStatuses.Given, DoseStatuses.Refused, DoseStatuses.Missed);
            if (normalized == null)
            {
                return ApiResponse<List<DoseDto>>.Fail("Trạng thái không hợp lệ. Chọn Pending, Given, Refused hoặc Missed.");
            }
            query = query.Where(r => r.Status == normalized);
        }

        var records = await query
            .OrderBy(r => r.ScheduledAt)
            .ToListAsync();

        return ApiResponse<List<DoseDto>>.Ok(records.Select(CareLogShared.ToDoseDto).ToList(), "Lấy danh sách thuốc hôm nay thành công.");
    }

    public async Task<ApiResponse<DoseDto>> UpdateDoseAsync(int userId, int medicationRecordId, UpdateDoseDto dto)
    {
        var status = NormalizeStatus(dto.Status, DoseStatuses.Given, DoseStatuses.Refused, DoseStatuses.Missed);
        if (status == null)
        {
            return ApiResponse<DoseDto>.Fail("Trạng thái không hợp lệ. Chọn Given, Refused hoặc Missed.");
        }

        if (status != DoseStatuses.Given && string.IsNullOrWhiteSpace(dto.Notes))
        {
            return ApiResponse<DoseDto>.Fail("Vui lòng nhập lý do khi cụ từ chối uống hoặc thiếu thuốc.");
        }

        var record = await CareLogShared.DoseQuery(_context)
            .FirstOrDefaultAsync(r => r.MedicationRecordId == medicationRecordId);
        if (record == null)
        {
            return ApiResponse<DoseDto>.Fail("Không tìm thấy liều thuốc.");
        }

        var (staff, elderly, error) = await GetWritableAsync(userId, record.MedicationPlan.ElderlyId, forDose: true);
        if (error != null)
        {
            return ApiResponse<DoseDto>.Fail(error);
        }

        if (record.Status != DoseStatuses.Pending)
        {
            return ApiResponse<DoseDto>.Fail($"Liều thuốc này đã được ghi nhận: {DoseStatuses.Label(record.Status)}.");
        }

        var now = VietnamTime.Now;
        record.Status = status;
        record.RecordedAt = now;
        record.StaffId = staff!.UserId;
        record.Staff = staff;
        record.Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();

        var plan = record.MedicationPlan;
        var data = JsonSerializer.Serialize(new
        {
            record.MedicationRecordId,
            plan.MedicationName,
            plan.Dosage,
            record.ScheduledAt,
            Status = status
        }, JsonOptions);
        var log = NewLog(staff, elderly!.ElderlyId, CareLogTypes.Medication,
            $"{plan.MedicationName} {plan.Dosage}: {DoseStatuses.Label(status)}", record.Notes, data, false);
        await _context.CareLogs.AddAsync(log);

        // Hướng A: Given / Refused / Missed đều notify Family (Given = đã cho uống; Refused/Missed kèm lý do).
        await CareLogShared.NotifyFamilyAsync(_context, elderly.ElderlyId,
            $"{elderly.FullName}: {DoseStatuses.Label(status).ToLowerInvariant()}",
            $"{plan.MedicationName} {plan.Dosage} lúc {record.ScheduledAt:HH:mm}."
                + (status == DoseStatuses.Given ? string.Empty : $" Lý do: {record.Notes}"),
            "Medication", nameof(MedicationRecord), record.MedicationRecordId);

        // CL-07: từ chối uống 2 lần liên tiếp cùng một thuốc → cảnh báo gia đình và quản lý
        if (status == DoseStatuses.Refused)
        {
            var previous = await _context.MedicationRecords
                .Where(r => r.MedicationPlanId == record.MedicationPlanId
                         && r.MedicationRecordId != record.MedicationRecordId
                         && r.ScheduledAt < record.ScheduledAt
                         && r.Status != DoseStatuses.Pending)
                .OrderByDescending(r => r.ScheduledAt)
                .Select(r => r.Status)
                .FirstOrDefaultAsync();
            if (previous == DoseStatuses.Refused)
            {
                var title = $"Cảnh báo: {elderly.FullName} từ chối thuốc 2 lần liên tiếp";
                var message = $"{plan.MedicationName} {plan.Dosage} bị từ chối ở 2 liều liên tiếp (gần nhất lúc {record.ScheduledAt:HH:mm dd/MM}).";
                await CareLogShared.NotifyFamilyAsync(_context, elderly.ElderlyId, title, message,
                    "MedicationAlert", nameof(MedicationRecord), record.MedicationRecordId);
                await CareLogShared.NotifyManagersAsync(_context, title, message,
                    "MedicationAlert", nameof(MedicationRecord), record.MedicationRecordId);
            }
        }

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "UPDATE_MEDICATION_DOSE", nameof(MedicationRecord), record.MedicationRecordId.ToString(), new
        {
            ElderlyId = elderly.ElderlyId,
            Status = record.Status
        });
        return ApiResponse<DoseDto>.Ok(CareLogShared.ToDoseDto(record), "Ghi nhận thuốc thành công.");
    }

    // ===== Sự cố & cảnh báo =====

    public async Task<ApiResponse<List<IncidentDto>>> GetIncidentsAsync(int userId, string? status, int days)
    {
        await MedicalIncidentSchema.EnsureSchemaAndSeedAsync(_context);
        var staff = await GetStaffAsync(userId);
        if (staff == null)
        {
            return ApiResponse<List<IncidentDto>>.Fail("Tài khoản chưa có hồ sơ nhân viên.");
        }

        var from = VietnamTime.Now.AddDays(-Math.Clamp(days, 1, 90));
        var query = CareLogShared.IncidentQuery(_context)
            .Where(i => i.ReportedAt >= from);

        if (!string.IsNullOrWhiteSpace(status))
        {
            query = query.Where(i => i.Status == status);
        }

        var incidents = await query.OrderByDescending(i => i.ReportedAt).ToListAsync();
        return ApiResponse<List<IncidentDto>>.Ok(incidents.Select(CareLogShared.ToIncidentDto).ToList(), "Lấy danh sách sự cố thành công.");
    }

    public async Task<ApiResponse<IncidentDto>> CreateIncidentAsync(int userId, CreateIncidentDto dto)
    {
        await MedicalIncidentSchema.EnsureSchemaAndSeedAsync(_context);
        await OperationsSchema.EnsureFeaturesAsync(_context);
        var staff = await _context.Users
            .Include(u => u.Roles)
            .Include(u => u.StaffProfile)
            .FirstOrDefaultAsync(u => u.UserId == userId && u.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Admin"));
        if (staff == null)
        {
            return ApiResponse<IncidentDto>.Fail("Tài khoản chưa có hồ sơ nhân viên.");
        }

        var elderly = await GetElderlyInCenterAsync(staff, dto.ElderlyId);
        if (elderly == null)
        {
            return ApiResponse<IncidentDto>.Fail("Không tìm thấy người cao tuổi trong trung tâm của bạn.");
        }

        var rawType = (dto.IncidentType ?? string.Empty).Trim();
        var upperType = rawType.ToUpperInvariant();
        IncidentDefinition? definition = null;
        if (dto.IncidentDefinitionId.HasValue)
        {
            definition = await _context.IncidentDefinitions
                .FirstOrDefaultAsync(d => d.DefinitionId == dto.IncidentDefinitionId.Value);
            if (definition == null)
            {
                return ApiResponse<IncidentDto>.Fail("Loại sự cố chuẩn được chọn không tồn tại.");
            }
        }
        else if (!string.IsNullOrWhiteSpace(rawType))
        {
            definition = await _context.IncidentDefinitions
                .FirstOrDefaultAsync(d => d.IsActive && (d.Code == upperType || d.Name == rawType));
        }

        var incidentType = definition != null && (string.IsNullOrWhiteSpace(rawType) || rawType.Equals(definition.Code, StringComparison.OrdinalIgnoreCase))
            ? definition.Name
            : (!string.IsNullOrWhiteSpace(rawType) ? rawType : definition?.Name ?? string.Empty);

        if (string.IsNullOrWhiteSpace(incidentType))
        {
            return ApiResponse<IncidentDto>.Fail("Vui lòng chọn hoặc nhập loại sự cố.");
        }

        var isUrgent = IncidentTypes.Urgent.Contains(upperType)
            || string.Equals(definition?.Code, IncidentTypes.Stroke, StringComparison.OrdinalIgnoreCase)
            || string.Equals(definition?.Code, IncidentTypes.Lost, StringComparison.OrdinalIgnoreCase);

        if (definition == null && isUrgent)
        {
            incidentType = upperType;
        }

        string? severity;
        if (isUrgent)
        {
            severity = IncidentSeverities.Critical;
        }
        else if (!string.IsNullOrWhiteSpace(dto.Severity))
        {
            severity = NormalizeStatus(dto.Severity, IncidentSeverities.All);
            if (severity == null)
            {
                return ApiResponse<IncidentDto>.Fail($"Mức độ không hợp lệ. Chọn một trong: {string.Join(", ", IncidentSeverities.All)}.");
            }
        }
        else if (definition != null)
        {
            severity = definition.DefaultSeverity;
        }
        else
        {
            severity = IncidentSeverities.Medium;
        }

        var now = VietnamTime.Now;
        var occurredAt = dto.OccurredAt ?? now;
        if (occurredAt > now.AddMinutes(5))
        {
            return ApiResponse<IncidentDto>.Fail("Thời điểm xảy ra không được ở tương lai.");
        }

        var incident = new IncidentReport
        {
            ElderlyId = elderly.ElderlyId,
            ReportedBy = staff.UserId,
            IncidentDefinitionId = definition?.DefinitionId,
            IncidentType = incidentType,
            Severity = severity,
            Description = dto.Description.Trim(),
            OccurredAt = occurredAt,
            ReportedAt = now,
            Status = IncidentStatuses.Open,
            IsSupplyConfirmed = false,
            SupplyChargeAmount = 0,
            Elderly = elderly,
            ReportedByNavigation = staff,
            IncidentDefinition = definition
        };
        await _context.IncidentReports.AddAsync(incident);

        await CareLogShared.NotifyFamilyAsync(_context, elderly.ElderlyId,
            isUrgent ? $"KHẨN CẤP: {elderly.FullName}" : $"Sự cố của {elderly.FullName}",
            incident.Description,
            "Incident", nameof(IncidentReport), incident.IncidentId);

        if (severity == IncidentSeverities.High || severity == IncidentSeverities.Critical || definition?.RequiresDoctorDecision == true)
        {
            var medicalIds = await _context.Users
                .Include(u => u.StaffProfile)
                .Include(u => u.Roles)
                .Where(u => u.IsActive && u.UserId != staff.UserId &&
                    (u.Roles.Any(r => r.RoleName == "Center" || r.RoleName == "CenterManager")
                     || u.StaffProfile != null))
                .Select(u => new { u.UserId, Position = u.StaffProfile != null ? u.StaffProfile.Position : null, IsCenter = u.Roles.Any(r => r.RoleName == "Center" || r.RoleName == "CenterManager") })
                .ToListAsync();

            var targetIds = medicalIds
                .Where(x => x.IsCenter || StaffTitles.IsMedicalDecisionMaker(x.Position))
                .Select(x => x.UserId)
                .ToList();

            await CareLogShared.AddNotificationsAsync(_context, targetIds,
                severity == IncidentSeverities.Critical ? $"CẦN BÁC SĨ KHẨN: {elderly.FullName}" : $"Sự cố cần đánh giá Y tế: {elderly.FullName}",
                $"{incidentType} ({severity}) — {incident.Description}",
                "Incident", nameof(IncidentReport), incident.IncidentId);
        }

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "CREATE_INCIDENT", nameof(IncidentReport), incident.IncidentId.ToString(), new
        {
            ElderlyId = elderly.ElderlyId,
            IncidentType = incident.IncidentType,
            Severity = incident.Severity
        });
        return ApiResponse<IncidentDto>.Ok(CareLogShared.ToIncidentDto(incident), "Báo sự cố thành công.");
    }

    public async Task<ApiResponse<IncidentDto>> UpdateIncidentAsync(int userId, int incidentId, UpdateIncidentDto dto)
    {
        var status = NormalizeStatus(dto.Status, IncidentStatuses.InProgress, IncidentStatuses.Resolved);
        if (status == null)
        {
            return ApiResponse<IncidentDto>.Fail("Trạng thái không hợp lệ. Chọn InProgress hoặc Resolved.");
        }

        if (status == IncidentStatuses.Resolved && string.IsNullOrWhiteSpace(dto.ResolutionNotes))
        {
            return ApiResponse<IncidentDto>.Fail("Vui lòng nhập kết quả xử lý khi đóng sự cố.");
        }

        var staff = await GetStaffAsync(userId);
        if (staff == null)
        {
            return ApiResponse<IncidentDto>.Fail("Tài khoản chưa có hồ sơ nhân viên.");
        }

        var incident = await CareLogShared.IncidentQuery(_context)
            .FirstOrDefaultAsync(i => i.IncidentId == incidentId);
        if (incident == null)
        {
            return ApiResponse<IncidentDto>.Fail("Không tìm thấy sự cố trong trung tâm của bạn.");
        }

        if (incident.Status == IncidentStatuses.Resolved)
        {
            return ApiResponse<IncidentDto>.Fail("Sự cố đã được đóng.");
        }

        if (status == IncidentStatuses.Resolved
            && (incident.MedicalDecision == MedicalDecisions.TransferHospital || !string.IsNullOrWhiteSpace(incident.HospitalName))
            && !incident.DecisionBy.HasValue)
        {
            return ApiResponse<IncidentDto>.Fail("Vui lòng chọn Bác sĩ duyệt chuyển viện trước khi hoàn tất sự cố.");
        }

        incident.Status = status;
        if (!string.IsNullOrWhiteSpace(dto.ResolutionNotes))
        {
            incident.ResolutionNotes = dto.ResolutionNotes.Trim();
        }
        if (status == IncidentStatuses.Resolved)
        {
            incident.ResolvedAt = VietnamTime.Now;
        }

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "UPDATE_INCIDENT", nameof(IncidentReport), incident.IncidentId.ToString(), new
        {
            Status = incident.Status
        });
        return ApiResponse<IncidentDto>.Ok(CareLogShared.ToIncidentDto(incident), "Cập nhật sự cố thành công.");
    }

    // ===== Helpers =====

    private async Task<User?> GetStaffAsync(int userId)
    {
        await CareLogSchema.EnsureColumnsAsync(_context);
        return await _context.Users
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId && u.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Admin"));
    }

    private Task<ElderlyMember?> GetElderlyInCenterAsync(User staff, int elderlyId) =>
        _context.ElderlyMembers.FirstOrDefaultAsync(e => e.ElderlyId == elderlyId && e.IsActive);

    /// <summary>
    /// Kiểm tra trước khi ghi: là staff và cụ đã check-in hôm nay
    /// </summary>
    private async Task<(User? Staff, ElderlyMember? Elderly, string? Error)> GetWritableAsync(int userId, int elderlyId, bool forDose = false)
    {
        var staff = await GetStaffAsync(userId);
        if (staff == null)
        {
            return (null, null, "Tài khoản chưa có hồ sơ nhân viên.");
        }

        var elderly = await GetElderlyInCenterAsync(staff, elderlyId);
        if (elderly == null)
        {
            return (staff, null, "Không tìm thấy người cao tuổi.");
        }

        var today = VietnamTime.Today;
        var checkedIn = await _context.AttendanceRecords
            .AnyAsync(a => a.ElderlyId == elderlyId && a.AttendanceDate == today && a.CheckInAt != null);
        if (!checkedIn)
        {
            return (staff, elderly, "Người cao tuổi chưa check-in hôm nay.");
        }

        // BR-33 / SR-39 (SDD 3.4): chỉ staff được phân công cụ này hôm nay mới được ghi
        var assigned = forDose ? await GetVisibleElderlyIdsAsync(staff) : await GetAssignedElderlyIdsAsync(staff);
        if (assigned != null && !assigned.Contains(elderlyId))
        {
            return (staff, elderly, NotAssignedMessage);
        }

        // CL-06 / SR-26: sau khi chốt (CLOSE) staff không được ghi thêm vào care log hôm nay
        if (await HasTodayAsync(elderlyId, CareLogTypes.Close))
        {
            return (staff, elderly, "Care log hôm nay đã chốt, không thể ghi thêm.");
        }

        return (staff, elderly, null);
    }

    // ===== Xác nhận y tế & chốt ngày (CL-06) =====

    public async Task<ApiResponse<CareLogEntryDto>> MarkMedicalDoneAsync(int userId, int elderlyId, CareLogDayActionDto dto)
    {
        var (staff, elderly, error) = await GetWritableAsync(userId, elderlyId);
        if (error != null)
        {
            return ApiResponse<CareLogEntryDto>.Fail(error);
        }

        if (await HasTodayAsync(elderlyId, CareLogTypes.MedicalDone))
        {
            return ApiResponse<CareLogEntryDto>.Fail("Đã xác nhận phần y tế hôm nay.");
        }

        var missing = new List<string>();
        if (!await HasTodayAsync(elderlyId, CareLogTypes.Vitals))
        {
            missing.Add("chưa đo chỉ số sức khỏe");
        }

        var now = VietnamTime.Now;
        var (from, _) = VietnamTime.DayRange(VietnamTime.Today);
        var pendingDue = await _context.MedicationRecords
            .CountAsync(r => r.MedicationPlan.ElderlyId == elderlyId
                          && r.Status == DoseStatuses.Pending
                          && r.ScheduledAt >= from && r.ScheduledAt <= now);
        if (pendingDue > 0)
        {
            missing.Add($"còn {pendingDue} liều thuốc tới giờ chưa ghi nhận");
        }

        if (missing.Count > 0)
        {
            return ApiResponse<CareLogEntryDto>.Fail($"Chưa thể xác nhận y tế: {string.Join("; ", missing)}.", missing);
        }

        return await AddDayMarkerAsync(staff!, elderly!.ElderlyId, CareLogTypes.MedicalDone,
            "Đã hoàn tất đo chỉ số và cho uống thuốc trong ngày", dto.Notes, "MEDICAL_DONE_CARE_LOG");
    }

    public async Task<ApiResponse<CareLogEntryDto>> CloseDayAsync(int userId, int elderlyId, CareLogDayActionDto dto)
    {
        var (staff, elderly, error) = await GetWritableAsync(userId, elderlyId);
        if (error != null)
        {
            return ApiResponse<CareLogEntryDto>.Fail(error, ErrorCodeOf(error));
        }

        // CL-06: chốt sau khi phần y tế đã xác nhận (MEDICAL_DONE)
        if (!await HasTodayAsync(elderlyId, CareLogTypes.MedicalDone))
        {
            return ApiResponse<CareLogEntryDto>.Fail("Cần xác nhận phần y tế (chỉ số, thuốc) trước khi chốt care log.", ErrorCodes.BusinessRule);
        }

        return await AddDayMarkerAsync(staff!, elderly!.ElderlyId, CareLogTypes.Close,
            "Đã chốt care log trong ngày", dto.Notes, "CLOSE_CARE_LOG");
    }

    private async Task<ApiResponse<CareLogEntryDto>> AddDayMarkerAsync(User staff, int elderlyId, string careType,
        string description, string? notes, string auditAction)
    {
        var log = NewLog(staff, elderlyId, careType, description, string.IsNullOrWhiteSpace(notes) ? null : notes.Trim(), null, false);
        await _context.CareLogs.AddAsync(log);
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, staff.UserId, auditAction, nameof(CareLog), log.CareLogId.ToString(),
            new { ElderlyId = elderlyId, CareType = careType });

        return ApiResponse<CareLogEntryDto>.Ok(CareLogShared.ToEntryDto(log),
            careType == CareLogTypes.Close ? "Đã chốt care log hôm nay." : "Đã xác nhận phần y tế hôm nay.");
    }

    private const string NotAssignedMessage = "Người cao tuổi này không thuộc nhóm bạn phụ trách hôm nay.";

    /// <summary>Đổi câu lỗi của GetWritableAsync thành mã lỗi để controller chọn mã HTTP.</summary>
    private static string ErrorCodeOf(string error) => error switch
    {
        NotAssignedMessage => ErrorCodes.AccessDenied,                   // BR-33 → 403
        "Không tìm thấy người cao tuổi." => ErrorCodes.NotFound,         // → 404
        _ => ErrorCodes.BusinessRule                                     // chưa check-in, đã chốt... → 400
    };

    /// <summary>Phạm vi XEM và ghi thuốc: Admin, Điều dưỡng trưởng, Bác sĩ trưởng không giới hạn.</summary>
    private async Task<HashSet<int>?> GetVisibleElderlyIdsAsync(User staff) =>
        (await StaffAccess.LoadAsync(_context, staff.UserId)).SeesAllElderly
            ? null
            : await GetAssignedElderlyIdsAsync(staff);

    /// <summary>
    /// BR-33: id các cụ được phân cho staff trong kế hoạch HÔM NAY đã công bố/xác nhận
    /// (qua nhóm chăm sóc hoặc phân công trực tiếp). Trả về null = không giới hạn (tài khoản Admin).
    /// Nếu hôm nay chưa có kế hoạch được công bố, staff không có cụ nào được phân.
    /// </summary>
    private async Task<HashSet<int>?> GetAssignedElderlyIdsAsync(User staff)
    {
        if (staff.Roles.Any(r => r.RoleName == "Admin"))
        {
            return null;
        }

        return await StaffScope.GetAssignedElderlyIdsAsync(_context, staff.UserId, VietnamTime.Today);
    }

    private Task<bool> HasTodayAsync(int elderlyId, string careType)
    {
        var (from, to) = VietnamTime.DayRange(VietnamTime.Today);
        return _context.CareLogs.AnyAsync(c => c.ElderlyId == elderlyId && c.CareType == careType
                                            && c.RecordedAt >= from && c.RecordedAt < to);
    }

    private static CareLog NewLog(User staff, int elderlyId, string careType, string description, string? notes, string? data, bool isInternal) => new()
    {
        ElderlyId = elderlyId,
        StaffId = staff.UserId,
        Staff = staff,
        RecordedAt = VietnamTime.Now,
        CareType = careType,
        Description = description,
        Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim(),
        Data = data,
        IsInternal = isInternal
    };

    private static string? ToJson(JsonElement? element) =>
        element is { ValueKind: not (JsonValueKind.Undefined or JsonValueKind.Null) } e ? e.GetRawText() : null;

    /// <summary>Trả về giá trị chuẩn (đúng hoa thường) nếu value nằm trong allowed, ngược lại null</summary>
    private static string? NormalizeStatus(string? value, params string[] allowed) =>
        allowed.FirstOrDefault(a => string.Equals(a, value?.Trim(), StringComparison.OrdinalIgnoreCase));

    private static string DescribeVitals(RecordVitalsDto dto)
    {
        var parts = new List<string>();
        if (dto.SystolicBp != null || dto.DiastolicBp != null)
            parts.Add($"HA {dto.SystolicBp?.ToString() ?? "?"}/{dto.DiastolicBp?.ToString() ?? "?"} mmHg");
        if (dto.HeartRate != null) parts.Add($"Mạch {dto.HeartRate} l/p");
        if (dto.SpO2 != null) parts.Add($"SpO2 {dto.SpO2}%");
        if (dto.Temperature != null) parts.Add($"Nhiệt độ {dto.Temperature.Value.ToString(CultureInfo.InvariantCulture)}°C");
        if (dto.BloodGlucose != null) parts.Add($"Đường huyết {dto.BloodGlucose.Value.ToString(CultureInfo.InvariantCulture)} mmol/L");
        return string.Join(" · ", parts);
    }

    /// <summary>
    /// So ngưỡng mặc định cho người cao tuổi. Medium = cần theo dõi (v &lt; lowWarn hoặc v &gt;= highWarn),
    /// High = nguy hiểm (v &lt; lowDanger hoặc v &gt;= highDanger).
    /// </summary>
    private static (List<string> Warnings, string? Severity) CheckVitals(RecordVitalsDto dto)
    {
        var warnings = new List<string>();
        string? severity = null;

        void Check(decimal? value, string label, string unit, decimal lowWarn, decimal highWarn, decimal lowDanger, decimal highDanger)
        {
            if (value == null) return;
            var v = value.Value;
            string? level = v < lowDanger || v >= highDanger ? IncidentSeverities.High
                          : v < lowWarn || v >= highWarn ? IncidentSeverities.Medium
                          : null;
            if (level == null) return;

            var direction = v < lowWarn ? "thấp" : "cao";
            warnings.Add($"{label} {direction} ({v.ToString(CultureInfo.InvariantCulture)} {unit})");
            if (IncidentSeverities.Rank(level) > IncidentSeverities.Rank(severity))
            {
                severity = level;
            }
        }

        Check(dto.SystolicBp, "Huyết áp tâm thu", "mmHg", 90, 140, 80, 180);
        Check(dto.DiastolicBp, "Huyết áp tâm trương", "mmHg", 60, 90, 50, 110);
        Check(dto.HeartRate, "Nhịp tim", "lần/phút", 50, 110, 40, 130);
        Check(dto.SpO2, "SpO2", "%", 95, 101, 90, 101);
        Check(dto.Temperature, "Nhiệt độ", "°C", 35.5m, 37.5m, 35m, 39m);
        Check(dto.BloodGlucose, "Đường huyết", "mmol/L", 3.9m, 11.1m, 3m, 16.7m);

        // IHS: đường huyết > 16,7 mmol/L (300 mg/dL) thì tránh vận động vừa / nặng
        if (dto.BloodGlucose is > 16.7m)
        {
            warnings.Add("Không cho cụ tập vận động hôm nay (đường huyết > 16,7 mmol/L)");
        }

        return (warnings, severity);
    }
}
