using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.CareLog;
using DayCareElderlyService.BLL.DTOs.Medication;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

public class MedicationService : IMedicationService
{
    private const int MaxGenerateDays = 60;
    private const long MaxPhotoBytes = 5 * 1024 * 1024;
    private static readonly HashSet<string> PhotoExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp"
    };
    private static readonly HashSet<string> PhotoContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg", "image/png", "image/webp"
    };

    private readonly AppDbContext _context;
    private readonly IImageStorageService _imageStorage;

    public MedicationService(AppDbContext context, IImageStorageService imageStorage)
    {
        _context = context;
        _imageStorage = imageStorage;
    }

    public async Task<ApiResponse<MedicationPlanDto>> CreatePlanAsync(int userId, int elderlyId, CreateMedicationPlanDto dto)
    {
        var (_, elderly, error) = await GetStaffElderlyAsync(userId, elderlyId, write: true);
        if (error != null)
        {
            return ApiResponse<MedicationPlanDto>.Fail(error);
        }

        var (times, timeError) = MedicationSchedule.ParseTimes(dto.ScheduleTimes);
        if (timeError != null)
        {
            return ApiResponse<MedicationPlanDto>.Fail(timeError);
        }

        // Kế hoạch thuốc theo ngày: luôn gán hôm nay, sinh liều 1 ngày.
        var today = VietnamTime.Today;
        var plan = new MedicationPlan
        {
            ElderlyId = elderly!.ElderlyId,
            MedicationName = dto.MedicationName.Trim(),
            Dosage = dto.Dosage.Trim(),
            Instructions = string.IsNullOrWhiteSpace(dto.Instructions) ? null : dto.Instructions.Trim(),
            StartDate = today,
            EndDate = today,
            IsActive = true,
            CreatedAt = VietnamTime.Now
        };

        await _context.MedicationPlans.AddAsync(plan);
        await _context.SaveChangesAsync();

        await GenerateForPlanAsync(plan, times!, today, today);

        await AuditLogWriter.WriteAsync(_context, userId, "CREATE_MEDICATION_PLAN", nameof(MedicationPlan),
            plan.MedicationPlanId.ToString(), new
            {
                elderly.ElderlyId,
                plan.MedicationName,
                ScheduleTimes = MedicationSchedule.ToLabels(times!)
            });

        plan.Elderly = elderly;
        return ApiResponse<MedicationPlanDto>.Ok(await ToDtoAsync(plan), "Tạo kế hoạch thuốc thành công.");
    }

    public async Task<ApiResponse<List<MedicationPlanDto>>> GetPlansAsync(int userId, int elderlyId, bool? activeOnly)
    {
        var (_, elderly, error) = await GetStaffElderlyAsync(userId, elderlyId);
        if (error != null)
        {
            return ApiResponse<List<MedicationPlanDto>>.Fail(error);
        }

        var query = _context.MedicationPlans
            .Include(p => p.Elderly)
            .Where(p => p.ElderlyId == elderly!.ElderlyId);

        if (activeOnly == true)
        {
            query = query.Where(p => p.IsActive);
        }

        var plans = await query
            .OrderByDescending(p => p.CreatedAt)
            .ThenByDescending(p => p.MedicationPlanId)
            .ToListAsync();

        var result = new List<MedicationPlanDto>();
        foreach (var plan in plans)
        {
            result.Add(await ToDtoAsync(plan));
        }

        return ApiResponse<List<MedicationPlanDto>>.Ok(result, "Lấy danh sách kế hoạch thuốc thành công.");
    }

    public async Task<ApiResponse<MedicationPlanDto>> UpdatePlanAsync(int userId, int planId, UpdateMedicationPlanDto dto)
    {
        await CareLogSchema.EnsureColumnsAsync(_context);

        var plan = await _context.MedicationPlans
            .Include(p => p.Elderly)
            .FirstOrDefaultAsync(p => p.MedicationPlanId == planId);
        if (plan == null)
        {
            return ApiResponse<MedicationPlanDto>.Fail("Không tìm thấy kế hoạch thuốc.");
        }

        var (staff, _, error) = await GetStaffElderlyAsync(userId, plan.ElderlyId, write: true);
        if (error != null)
        {
            return ApiResponse<MedicationPlanDto>.Fail(error);
        }

        List<TimeOnly>? times = null;
        if (dto.ScheduleTimes is { Count: > 0 })
        {
            var (parsed, timeError) = MedicationSchedule.ParseTimes(dto.ScheduleTimes);
            if (timeError != null)
            {
                return ApiResponse<MedicationPlanDto>.Fail(timeError);
            }
            times = parsed;
        }

        plan.MedicationName = dto.MedicationName.Trim();
        plan.Dosage = dto.Dosage.Trim();
        plan.Instructions = string.IsNullOrWhiteSpace(dto.Instructions) ? null : dto.Instructions.Trim();

        await _context.SaveChangesAsync();

        // Đổi giờ uống: dọn Pending tương lai không khớp rồi sinh lại liều hôm nay (nếu plan là hôm nay).
        var removed = await RemoveStalePendingDosesAsync(plan, times);
        if (plan.IsActive && times != null)
        {
            var today = VietnamTime.Today;
            var from = plan.StartDate > today ? plan.StartDate : today;
            var to = plan.EndDate ?? from;
            if (to < from) to = from;
            await GenerateForPlanAsync(plan, times, from, to);
        }

        await AuditLogWriter.WriteAsync(_context, staff!.UserId, "UPDATE_MEDICATION_PLAN", nameof(MedicationPlan),
            plan.MedicationPlanId.ToString(), new { plan.MedicationName, plan.IsActive, RemovedPendingDoses = removed });

        return ApiResponse<MedicationPlanDto>.Ok(await ToDtoAsync(plan), "Cập nhật kế hoạch thuốc thành công.");
    }

    public async Task<ApiResponse<GenerateDosesResultDto>> GenerateDosesAsync(int userId, int planId, GenerateDosesDto dto)
    {
        await CareLogSchema.EnsureColumnsAsync(_context);

        var plan = await _context.MedicationPlans
            .Include(p => p.Elderly)
            .FirstOrDefaultAsync(p => p.MedicationPlanId == planId);
        if (plan == null)
        {
            return ApiResponse<GenerateDosesResultDto>.Fail("Không tìm thấy kế hoạch thuốc.");
        }

        var (_, _, error) = await GetStaffElderlyAsync(userId, plan.ElderlyId, write: true);
        if (error != null)
        {
            return ApiResponse<GenerateDosesResultDto>.Fail(error);
        }

        if (!plan.IsActive)
        {
            return ApiResponse<GenerateDosesResultDto>.Fail("Kế hoạch thuốc đang tắt, không tạo liều mới.");
        }

        var (times, timeError) = MedicationSchedule.ParseTimes(dto.ScheduleTimes);
        if (timeError != null)
        {
            return ApiResponse<GenerateDosesResultDto>.Fail(timeError);
        }

        // Mặc định chỉ hôm nay (model kế hoạch theo ngày).
        var today = VietnamTime.Today;
        var from = dto.From ?? today;
        if (from < plan.StartDate) from = plan.StartDate;

        var to = dto.To ?? plan.EndDate ?? from;
        if (plan.EndDate.HasValue && to > plan.EndDate.Value) to = plan.EndDate.Value;
        if (to < from)
        {
            return ApiResponse<GenerateDosesResultDto>.Fail("Khoảng ngày tạo liều không hợp lệ.");
        }

        if ((to.DayNumber - from.DayNumber + 1) > MaxGenerateDays)
        {
            return ApiResponse<GenerateDosesResultDto>.Fail($"Chỉ tạo tối đa {MaxGenerateDays} ngày một lần.");
        }

        var (created, skipped) = await GenerateForPlanAsync(plan, times!, from, to);
        var labels = MedicationSchedule.ToLabels(times!);

        await AuditLogWriter.WriteAsync(_context, userId, "GENERATE_MEDICATION_DOSES", nameof(MedicationPlan),
            plan.MedicationPlanId.ToString(),
            new { From = from, To = to, ScheduleTimes = labels, Created = created, Skipped = skipped });

        return ApiResponse<GenerateDosesResultDto>.Ok(new GenerateDosesResultDto
        {
            MedicationPlanId = plan.MedicationPlanId,
            From = from,
            To = to,
            ScheduleTimes = labels,
            CreatedCount = created,
            SkippedExistingCount = skipped
        }, $"Đã tạo {created} liều mới (bỏ qua {skipped} liều đã có).");
    }

    public async Task<ApiResponse<MedicationPlanDto>> UploadImageAsync(int userId, int planId, PhotoUploadFile file)
    {
        await CareLogSchema.EnsureColumnsAsync(_context);

        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!PhotoExtensions.Contains(extension) || !PhotoContentTypes.Contains(file.ContentType.ToLowerInvariant()))
        {
            return ApiResponse<MedicationPlanDto>.Fail("Ảnh không hợp lệ. Chỉ nhận jpg, png, webp.");
        }
        if (file.Length == 0 || file.Length > MaxPhotoBytes)
        {
            return ApiResponse<MedicationPlanDto>.Fail("Ảnh phải lớn hơn 0 và tối đa 5MB.");
        }

        var plan = await _context.MedicationPlans
            .Include(p => p.Elderly)
            .FirstOrDefaultAsync(p => p.MedicationPlanId == planId);
        if (plan == null)
        {
            return ApiResponse<MedicationPlanDto>.Fail("Không tìm thấy kế hoạch thuốc.");
        }

        var (_, _, error) = await GetStaffElderlyAsync(userId, plan.ElderlyId, write: true);
        if (error != null)
        {
            return ApiResponse<MedicationPlanDto>.Fail(error);
        }

        if (!_imageStorage.IsConfigured)
        {
            return ApiResponse<MedicationPlanDto>.Fail("Máy chủ chưa cấu hình Cloudinary, chưa thể tải ảnh.");
        }

        var oldPublicId = plan.ImagePublicId;
        var publicId = _imageStorage.MedicationPlanImagePublicId(plan.MedicationPlanId)
                       + "-" + Random.Shared.Next(100000, 999999);

        string url;
        try
        {
            url = await _imageStorage.UploadAsync(file.Content, file.FileName, publicId);
        }
        catch (InvalidOperationException ex)
        {
            return ApiResponse<MedicationPlanDto>.Fail(ex.Message);
        }

        plan.ImageUrl = url;
        plan.ImagePublicId = publicId;
        await _context.SaveChangesAsync();

        if (!string.IsNullOrWhiteSpace(oldPublicId))
        {
            await _imageStorage.DeleteAsync(oldPublicId);
        }

        await AuditLogWriter.WriteAsync(_context, userId, "UPLOAD_MEDICATION_PLAN_IMAGE", nameof(MedicationPlan),
            plan.MedicationPlanId.ToString(), new { publicId });

        return ApiResponse<MedicationPlanDto>.Ok(await ToDtoAsync(plan), "Tải ảnh thuốc thành công.");
    }

    public async Task<ApiResponse<MedicationPlanDto>> DeleteImageAsync(int userId, int planId)
    {
        await CareLogSchema.EnsureColumnsAsync(_context);

        var plan = await _context.MedicationPlans
            .Include(p => p.Elderly)
            .FirstOrDefaultAsync(p => p.MedicationPlanId == planId);
        if (plan == null)
        {
            return ApiResponse<MedicationPlanDto>.Fail("Không tìm thấy kế hoạch thuốc.");
        }

        var (_, _, error) = await GetStaffElderlyAsync(userId, plan.ElderlyId, write: true);
        if (error != null)
        {
            return ApiResponse<MedicationPlanDto>.Fail(error);
        }

        if (string.IsNullOrWhiteSpace(plan.ImageUrl) && string.IsNullOrWhiteSpace(plan.ImagePublicId))
        {
            return ApiResponse<MedicationPlanDto>.Fail("Kế hoạch thuốc chưa có ảnh.");
        }

        var publicId = plan.ImagePublicId;
        plan.ImageUrl = null;
        plan.ImagePublicId = null;
        await _context.SaveChangesAsync();

        if (!string.IsNullOrWhiteSpace(publicId))
        {
            await _imageStorage.DeleteAsync(publicId);
        }

        await AuditLogWriter.WriteAsync(_context, userId, "DELETE_MEDICATION_PLAN_IMAGE", nameof(MedicationPlan),
            plan.MedicationPlanId.ToString(), null);

        return ApiResponse<MedicationPlanDto>.Ok(await ToDtoAsync(plan), "Đã xoá ảnh thuốc.");
    }

    private async Task<(int Created, int Skipped)> GenerateForPlanAsync(
        MedicationPlan plan, IReadOnlyList<TimeOnly> times, DateOnly from, DateOnly to)
    {
        var rangeFrom = VietnamTime.DayRange(from).From;
        var rangeTo = VietnamTime.DayRange(to).To;

        var existing = await _context.MedicationRecords
            .Where(r => r.MedicationPlanId == plan.MedicationPlanId
                     && r.ScheduledAt >= rangeFrom
                     && r.ScheduledAt < rangeTo)
            .Select(r => r.ScheduledAt)
            .ToListAsync();
        var existingSet = existing.ToHashSet();

        var toAdd = new List<MedicationRecord>();
        var skipped = 0;

        for (var date = from; date <= to; date = date.AddDays(1))
        {
            if (date < plan.StartDate)
            {
                continue;
            }

            if (plan.EndDate.HasValue && date > plan.EndDate.Value)
            {
                continue;
            }

            foreach (var time in times)
            {
                var scheduledAt = date.ToDateTime(time);
                if (existingSet.Contains(scheduledAt))
                {
                    skipped++;
                    continue;
                }

                toAdd.Add(new MedicationRecord
                {
                    MedicationPlanId = plan.MedicationPlanId,
                    ScheduledAt = scheduledAt,
                    AdministeredDate = DateOnly.FromDateTime(scheduledAt),
                    AdministeredTime = TimeOnly.FromDateTime(scheduledAt),
                    Status = DoseStatuses.Pending
                });
                existingSet.Add(scheduledAt);
            }
        }

        if (toAdd.Count > 0)
        {
            await _context.MedicationRecords.AddRangeAsync(toAdd);
            await _context.SaveChangesAsync();
        }

        return (toAdd.Count, skipped);
    }

    public async Task<ApiResponse<List<DoseDto>>> GetDoseHistoryAsync(int userId, DoseHistoryFilterDto filter)
    {
        await CareLogSchema.EnsureColumnsAsync(_context);

        var staff = await _context.Users
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId && u.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Admin"));
        if (staff == null)
        {
            return ApiResponse<List<DoseDto>>.Fail("Tài khoản chưa có hồ sơ nhân viên.");
        }

        var toDate = filter.To ?? VietnamTime.Today;
        var fromDate = filter.From ?? toDate.AddDays(-6);
        if (toDate < fromDate)
        {
            return ApiResponse<List<DoseDto>>.Fail("Khoảng ngày không hợp lệ.");
        }

        if ((toDate.DayNumber - fromDate.DayNumber + 1) > 92)
        {
            return ApiResponse<List<DoseDto>>.Fail("Chỉ xem tối đa 92 ngày một lần.");
        }

        var rangeFrom = VietnamTime.DayRange(fromDate).From;
        var rangeTo = VietnamTime.DayRange(toDate).To;
        var take = Math.Clamp(filter.Take <= 0 ? 100 : filter.Take, 1, 500);

        var query = CareLogShared.DoseQuery(_context)
            .Where(r => r.ScheduledAt >= rangeFrom && r.ScheduledAt < rangeTo);

        var access = await StaffAccess.LoadAsync(_context, userId);
        if (!access.SeesAllElderly)
        {
            var assigned = await StaffScope.GetAssignedElderlyIdsAsync(_context, userId, VietnamTime.Today);
            query = query.Where(r => assigned.Contains(r.MedicationPlan.ElderlyId));
        }

        if (filter.ElderlyId is int elderlyId)
        {
            query = query.Where(r => r.MedicationPlan.ElderlyId == elderlyId);
        }

        if (!string.IsNullOrWhiteSpace(filter.Status))
        {
            var normalized = new[] { DoseStatuses.Pending, DoseStatuses.Given, DoseStatuses.Refused, DoseStatuses.Missed }
                .FirstOrDefault(s => string.Equals(s, filter.Status.Trim(), StringComparison.OrdinalIgnoreCase));
            if (normalized == null)
            {
                return ApiResponse<List<DoseDto>>.Fail("Trạng thái không hợp lệ. Chọn Pending, Given, Refused hoặc Missed.");
            }
            query = query.Where(r => r.Status == normalized);
        }

        var records = await query
            .OrderByDescending(r => r.ScheduledAt)
            .Take(take)
            .ToListAsync();

        return ApiResponse<List<DoseDto>>.Ok(
            records.Select(CareLogShared.ToDoseDto).ToList(),
            "Lấy lịch sử cho uống thuốc thành công.");
    }

    /// <summary>
    /// Xóa các liều Pending có ScheduledAt sau thời điểm hiện tại mà không còn hợp lệ:
    /// kế hoạch đã tạm dừng, nằm ngoài [StartDate, EndDate], hoặc không thuộc giờ uống mới.
    /// </summary>
    private async Task<int> RemoveStalePendingDosesAsync(MedicationPlan plan, List<TimeOnly>? newTimes)
    {
        var now = VietnamTime.Now;
        var futurePending = await _context.MedicationRecords
            .Where(r => r.MedicationPlanId == plan.MedicationPlanId
                     && r.Status == DoseStatuses.Pending
                     && r.ScheduledAt > now)
            .ToListAsync();

        var stale = futurePending.Where(r =>
        {
            var date = DateOnly.FromDateTime(r.ScheduledAt);
            return !plan.IsActive
                || date < plan.StartDate
                || (plan.EndDate.HasValue && date > plan.EndDate.Value)
                || (newTimes != null && !newTimes.Contains(TimeOnly.FromDateTime(r.ScheduledAt)));
        }).ToList();

        if (stale.Count > 0)
        {
            _context.MedicationRecords.RemoveRange(stale);
            await _context.SaveChangesAsync();
        }

        return stale.Count;
    }

    private async Task<(User? Staff, ElderlyMember? Elderly, string? Error)> GetStaffElderlyAsync(int userId, int elderlyId, bool write = false)
    {
        await CareLogSchema.EnsureColumnsAsync(_context);

        var staff = await _context.Users
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId && u.Roles.Any(r => r.RoleName == "Staff" || r.RoleName == "Admin"));
        if (staff == null)
        {
            return (null, null, "Tài khoản chưa có hồ sơ nhân viên.");
        }

        var elderly = await _context.ElderlyMembers
            .FirstOrDefaultAsync(e => e.ElderlyId == elderlyId && e.IsActive);
        if (elderly == null)
        {
            return (staff, null, "Không tìm thấy người cao tuổi.");
        }

        var access = await StaffAccess.LoadAsync(_context, userId);
        if (write && !access.CanManageMedicationPlans)
        {
            return (staff, elderly, "Chỉ Bác sĩ trưởng được lập hoặc sửa kế hoạch thuốc.");
        }
        if (!write && !access.SeesAllElderly
            && !(await StaffScope.GetAssignedElderlyIdsAsync(_context, userId, VietnamTime.Today)).Contains(elderlyId))
        {
            return (staff, elderly, "Người cao tuổi này không thuộc nhóm bạn phụ trách hôm nay.");
        }

        return (staff, elderly, null);
    }

    private async Task<MedicationPlanDto> ToDtoAsync(MedicationPlan plan)
    {
        var records = await _context.MedicationRecords
            .Where(r => r.MedicationPlanId == plan.MedicationPlanId)
            .Select(r => new { r.ScheduledAt, r.Status })
            .ToListAsync();

        return new MedicationPlanDto
        {
            MedicationPlanId = plan.MedicationPlanId,
            ElderlyId = plan.ElderlyId,
            ElderlyName = plan.Elderly?.FullName ?? string.Empty,
            MedicationName = plan.MedicationName,
            Dosage = plan.Dosage,
            Instructions = plan.Instructions,
            ScheduleTimes = MedicationSchedule.InferLabelsFromScheduledAts(records.Select(r => r.ScheduledAt)),
            StartDate = plan.StartDate,
            EndDate = plan.EndDate,
            IsActive = plan.IsActive,
            CreatedAt = plan.CreatedAt,
            PendingDoseCount = records.Count(r => r.Status == DoseStatuses.Pending),
            ImageUrl = plan.ImageUrl
        };
    }
}
