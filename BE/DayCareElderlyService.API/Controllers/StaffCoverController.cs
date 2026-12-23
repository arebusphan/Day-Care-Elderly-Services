using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.Services;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Nhân viên nghỉ đột xuất sau khi lịch đã công bố: báo nghỉ, nhận / giao cụ, trả cụ.
/// Không đổi trạng thái kế hoạch. Cụ được giao lưu bằng phân công trực tiếp, Notes = "COVER:{người cũ}".
/// Không được giao khác loại nhóm hoặc vượt định mức.
/// Người nghỉ mất quyền vì StaffScope trả rỗng khi lịch làm việc là Off / Leave.
/// </summary>
[ApiController]
[Route("api/staff-cover")]
[Authorize(Roles = "Staff,Center,CenterManager,Admin")]
public class StaffCoverController : ControllerBase
{
    private const string CoverPrefix = "COVER:";
    private const string SuddenPrefix = "Đột xuất: ";
    private const int MaxNormal = StaffAssignmentService.MaxNormalPerStaff;
    private const int MaxSupport = StaffAssignmentService.MaxNeedSupportPerStaff;

    private readonly AppDbContext _context;

    public StaffCoverController(AppDbContext context) => _context = context;

    public class AbsentDto
    {
        /// <summary>null = tự báo nghỉ</summary>
        public int? StaffId { get; set; }
        [Required(ErrorMessage = "Vui lòng ghi lý do nghỉ."), StringLength(200)]
        public string Reason { get; set; } = string.Empty;
    }

    public class AssignDto
    {
        [Required, MinLength(1, ErrorMessage = "Chọn ít nhất một người cao tuổi.")]
        public List<int> ElderlyIds { get; set; } = new();
        public int ToStaffId { get; set; }
    }

    public class ReturnDto { public int StaffId { get; set; } }

    private record StaffRow(int UserId, string FullName, string? Position, bool Off, string? Note);
    private record Owned(int ElderlyId, string Name, string Type, int OwnerId, int? CoveredFrom);

    private int UserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub") ?? "0");

    private static bool IsOff(StaffSchedule s) => !s.IsWorking || s.Availability is "Off" or "Leave";

    private static int? CoveredFrom(string? notes) =>
        notes != null && notes.StartsWith(CoverPrefix, StringComparison.Ordinal)
        && int.TryParse(notes[CoverPrefix.Length..], out var id) ? id : null;

    private static string TypeOf(string? mobility) => mobility is "Support" or "Cần hỗ trợ" ? "Support" : "Normal";

    private static bool CanCoordinate(StaffAccess a) => a.IsAdmin || a.IsManager || a.IsHeadNurse;

    private async Task<List<StaffRow>> LoadStaffAsync(DateOnly date)
    {
        var users = await _context.Users.AsNoTracking()
            .Where(u => u.IsActive && u.Roles.Any(r => r.RoleName == "Staff"))
            .Select(u => new { u.UserId, u.FullName, Position = u.StaffProfile != null ? u.StaffProfile.Position : null })
            .ToListAsync();
        var schedules = await _context.StaffSchedules.AsNoTracking().Where(s => s.WorkDate == date).ToListAsync();
        var byStaff = schedules.ToDictionary(s => s.StaffId);
        return users.Select(u =>
        {
            byStaff.TryGetValue(u.UserId, out var s);
            return new StaffRow(u.UserId, u.FullName, u.Position, s != null && IsOff(s), s?.Note);
        }).ToList();
    }

    /// <summary>Ai đang phụ trách cụ nào hôm nay: phân công trực tiếp ưu tiên hơn nhóm.</summary>
    private async Task<(int? PlanId, List<Owned> Rows)> LoadOwnershipAsync(DateOnly date)
    {
        var planId = await _context.DailySchedulePlans.AsNoTracking()
            .Where(p => p.PlanDate == date && StaffScope.ActivePlanStatuses.Contains(p.Status))
            .OrderByDescending(p => p.PlanId)
            .Select(p => (int?)p.PlanId)
            .FirstOrDefaultAsync();
        if (planId == null) return (null, new List<Owned>());

        var members = await _context.CareGroupMembers.AsNoTracking()
            .Where(m => m.Group.PlanId == planId && m.Group.StaffId != null)
            .Select(m => new { m.ElderlyId, StaffId = (int)m.Group.StaffId!, m.Elderly.FullName, m.Elderly.MobilityStatus })
            .ToListAsync();
        var assignments = await _context.StaffCareAssignments.AsNoTracking()
            .Where(a => a.PlanId == planId)
            .Select(a => new { a.ElderlyId, a.StaffId, a.Notes, a.Elderly.FullName, a.Elderly.MobilityStatus })
            .ToListAsync();

        var rows = members.ToDictionary(m => m.ElderlyId,
            m => new Owned(m.ElderlyId, m.FullName, TypeOf(m.MobilityStatus), m.StaffId, null));
        foreach (var a in assignments)
            rows[a.ElderlyId] = new Owned(a.ElderlyId, a.FullName, TypeOf(a.MobilityStatus), a.StaffId, CoveredFrom(a.Notes));
        return (planId, rows.Values.ToList());
    }

    private Task<List<int>> CoordinatorIdsAsync() => _context.Users
        .Where(u => u.IsActive && u.Roles.Any(r => r.RoleName == "Staff") && u.StaffProfile != null
                    && u.StaffProfile.Position == StaffTitles.HeadNurse)
        .Select(u => u.UserId)
        .ToListAsync();

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var today = VietnamTime.Today;
        var access = await StaffAccess.LoadAsync(_context, UserId);
        var staff = await LoadStaffAsync(today);
        var me = staff.FirstOrDefault(s => s.UserId == UserId);
        var canCoordinate = CanCoordinate(access);
        var (planId, rows) = await LoadOwnershipAsync(today);
        var names = staff.ToDictionary(s => s.UserId, s => s.FullName);

        return Ok(ApiResponse<object>.Ok(new
        {
            Date = today,
            HasPublishedPlan = planId != null,
            CanCoordinate = canCoordinate,
            CanTake = access.IsHeadNurse && me is { Off: false },
            MyUserId = UserId,
            IsStaff = me != null,
            IAmOff = me?.Off ?? false,
            MaxNormal,
            MaxSupport,
            Absent = !canCoordinate ? null : staff
                .Where(s => s.Off && (rows.Any(r => r.OwnerId == s.UserId || r.CoveredFrom == s.UserId)
                                      || (s.Note?.StartsWith(SuddenPrefix) ?? false)))
                .Select(s => new
                {
                    StaffId = s.UserId,
                    s.FullName,
                    Reason = s.Note,
                    Waiting = rows.Where(r => r.OwnerId == s.UserId)
                        .OrderBy(r => r.Type).ThenBy(r => r.Name)
                        .Select(r => new { r.ElderlyId, r.Name, r.Type }).ToList(),
                    Covered = rows.Where(r => r.CoveredFrom == s.UserId && r.OwnerId != s.UserId)
                        .OrderBy(r => r.Name)
                        .Select(r => new { r.ElderlyId, r.Name, r.Type, ToName = names.GetValueOrDefault(r.OwnerId) }).ToList()
                }).ToList(),
            Staff = !canCoordinate ? null : staff
                .Where(s => !s.Off)
                .Select(s =>
                {
                    var mine = rows.Where(r => r.OwnerId == s.UserId).ToList();
                    return new
                    {
                        StaffId = s.UserId,
                        s.FullName,
                        s.Position,
                        Normal = mine.Count(r => r.Type == "Normal"),
                        Support = mine.Count(r => r.Type == "Support")
                    };
                })
                .OrderBy(s => s.Normal + s.Support).ThenBy(s => s.FullName).ToList()
        }, "Lấy tình hình nghỉ đột xuất thành công."));
    }

    [HttpPost("absent")]
    public async Task<IActionResult> ReportAbsent([FromBody] AbsentDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Reason)) return Fail("Vui lòng ghi lý do nghỉ.");
        var targetId = dto.StaffId ?? UserId;
        if (targetId != UserId && !CanCoordinate(await StaffAccess.LoadAsync(_context, UserId)))
            return StatusCode(403, ApiResponse<object>.Fail("Chỉ Điều dưỡng trưởng hoặc Quản lý được báo nghỉ hộ."));

        var today = VietnamTime.Today;
        var target = (await LoadStaffAsync(today)).FirstOrDefault(s => s.UserId == targetId);
        if (target == null) return Fail("Không tìm thấy nhân viên.");
        if (target.Off) return Fail($"{target.FullName} đã được ghi nhận nghỉ hôm nay.");

        var schedule = await _context.StaffSchedules.FirstOrDefaultAsync(s => s.StaffId == targetId && s.WorkDate == today);
        if (schedule == null)
        {
            schedule = new StaffSchedule { StaffId = targetId, WorkDate = today };
            await _context.StaffSchedules.AddAsync(schedule);
        }
        schedule.IsWorking = false;
        schedule.Availability = "Leave";
        schedule.Note = SuddenPrefix + dto.Reason.Trim();

        var (_, rows) = await LoadOwnershipAsync(today);
        var count = rows.Count(r => r.OwnerId == targetId);
        var managers = await _context.Users
            .Where(u => u.IsActive && u.Roles.Any(r => r.RoleName == "Center" || r.RoleName == "CenterManager" || r.RoleName == "Admin"))
            .Select(u => u.UserId).ToListAsync();
        await CareLogShared.AddNotificationsAsync(_context, managers.Concat(await CoordinatorIdsAsync()),
            "Nhân viên nghỉ đột xuất",
            $"{target.FullName} nghỉ đột xuất, {count} cụ chưa có người chăm. Lý do: {dto.Reason.Trim()}",
            "StaffCover", "StaffSchedule", targetId);
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, UserId, "STAFF_SUDDEN_ABSENCE", nameof(StaffSchedule), targetId.ToString(),
            new { StaffId = targetId, dto.Reason, ElderlyCount = count });

        return Ok(ApiResponse<object>.Ok(new { ElderlyCount = count }, $"Đã ghi nhận nghỉ. {count} cụ đang chờ phân công."));
    }

    [HttpPost("assign")]
    public async Task<IActionResult> Assign([FromBody] AssignDto dto)
    {
        var access = await StaffAccess.LoadAsync(_context, UserId);
        if (!CanCoordinate(access))
            return StatusCode(403, ApiResponse<object>.Fail("Chỉ Điều dưỡng trưởng hoặc Quản lý được phân công."));

        var today = VietnamTime.Today;
        var staff = await LoadStaffAsync(today);
        var receiver = staff.FirstOrDefault(s => s.UserId == dto.ToStaffId);
        if (receiver == null || receiver.Off) return Fail("Người nhận không tồn tại hoặc đang nghỉ hôm nay.");

        var (planId, rows) = await LoadOwnershipAsync(today);
        if (planId == null) return Fail("Hôm nay chưa có lịch phân công được công bố.");
        var offIds = staff.Where(s => s.Off).Select(s => s.UserId).ToHashSet();
        var ids = dto.ElderlyIds.Distinct().ToList();
        var moving = rows.Where(r => ids.Contains(r.ElderlyId)).ToList();
        if (moving.Count != ids.Count || moving.Any(r => !offIds.Contains(r.OwnerId)))
            return Fail("Chỉ giao được cụ của nhân viên đang nghỉ hôm nay. Vui lòng tải lại danh sách.");

        // Quy tắc nhóm: cụ Normal chỉ giao người Normal, Support chỉ giao người Support; không vượt định mức.
        var after = rows.Where(r => r.OwnerId == receiver.UserId).Concat(moving).ToList();
        var normal = after.Count(r => r.Type == "Normal");
        var support = after.Count(r => r.Type == "Support");
        if (normal > 0 && support > 0)
            return Fail("Cụ Normal chỉ giao cho người chăm nhóm Normal, cụ Support chỉ giao cho người chăm nhóm Support.");
        if (normal > MaxNormal || support > MaxSupport)
            return Fail($"{receiver.FullName} không đủ chỗ (Normal tối đa {MaxNormal}, Support tối đa {MaxSupport}).");

        var existing = await _context.StaffCareAssignments
            .Where(a => a.PlanId == planId && ids.Contains(a.ElderlyId))
            .ToListAsync();
        foreach (var row in moving)
        {
            var note = $"{CoverPrefix}{row.CoveredFrom ?? row.OwnerId}";
            var assignment = existing.FirstOrDefault(a => a.ElderlyId == row.ElderlyId);
            if (assignment == null)
            {
                assignment = new StaffCareAssignment { PlanId = planId.Value, ElderlyId = row.ElderlyId, CreatedAt = DateTime.UtcNow };
                await _context.StaffCareAssignments.AddAsync(assignment);
            }
            assignment.StaffId = receiver.UserId;
            assignment.Notes = note;
        }

        var list = string.Join(", ", moving.Select(r => r.Name));
        if (receiver.UserId != UserId)
            await CareLogShared.AddNotificationsAsync(_context, new[] { receiver.UserId }, "Bạn được giao thêm người cao tuổi",
                $"Hôm nay bạn nhận thêm: {list}.", "StaffCover", "DailySchedulePlan", planId);
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, UserId, "STAFF_COVER_ASSIGN", nameof(StaffCareAssignment), planId.Value.ToString(),
            new { ToStaffId = receiver.UserId, Elderly = moving.Select(r => new { r.ElderlyId, FromStaffId = r.OwnerId }) });

        return Ok(ApiResponse<object>.Ok(new { Count = moving.Count }, $"Đã giao {moving.Count} cụ cho {receiver.FullName}."));
    }

    [HttpPost("return")]
    public async Task<IActionResult> Return([FromBody] ReturnDto dto)
    {
        if (!CanCoordinate(await StaffAccess.LoadAsync(_context, UserId)))
            return StatusCode(403, ApiResponse<object>.Fail("Chỉ Điều dưỡng trưởng hoặc Quản lý được trả cụ."));

        var today = VietnamTime.Today;
        var schedule = await _context.StaffSchedules.FirstOrDefaultAsync(s => s.StaffId == dto.StaffId && s.WorkDate == today);
        if (schedule == null || !IsOff(schedule)) return Fail("Nhân viên này không ở trạng thái nghỉ hôm nay.");
        schedule.IsWorking = true;
        schedule.Availability = "Working";
        schedule.Note = "Đi làm lại";

        var (planId, rows) = await LoadOwnershipAsync(today);
        var ids = rows.Where(r => r.CoveredFrom == dto.StaffId).Select(r => r.ElderlyId).ToList();
        var covered = await _context.StaffCareAssignments
            .Where(a => a.PlanId == planId && ids.Contains(a.ElderlyId)).ToListAsync();
        foreach (var assignment in covered)
        {
            assignment.StaffId = dto.StaffId;
            assignment.Notes = "Đã trả về sau khi nghỉ đột xuất";
        }
        await CareLogShared.AddNotificationsAsync(_context, new[] { dto.StaffId }, "Đã nhận lại người cao tuổi",
            $"Bạn nhận lại {covered.Count} cụ được phân công hôm nay.", "StaffCover", "DailySchedulePlan", planId);
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, UserId, "STAFF_COVER_RETURN", nameof(StaffCareAssignment), dto.StaffId.ToString(),
            new { dto.StaffId, ElderlyIds = ids });

        return Ok(ApiResponse<object>.Ok(new { Count = covered.Count }, $"Đã trả {covered.Count} cụ."));
    }

    private IActionResult Fail(string message) => BadRequest(ApiResponse<object>.Fail(message));
}
