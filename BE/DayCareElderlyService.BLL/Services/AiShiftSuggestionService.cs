using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.Models.Data;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// F-06: gợi ý phân nhân viên cho các nhóm chăm sóc của một kế hoạch ngày — theo quy tắc, KHÔNG dùng AI
/// (góp ý GVHD: bỏ AI ở phần phân lịch).
/// - Quy tắc: nhóm cần hỗ trợ và nhóm đông xếp trước; giao cho người ít ngày làm nhất trong 14 ngày,
///   nhóm cần hỗ trợ ưu tiên người ít ca hỗ trợ gần đây (tránh dồn việc).
/// - Kết quả luôn là bản nháp (BR-50): không ghi DB, Manager xem rồi bấm áp dụng.
/// (Tên lớp / API giữ nguyên để FE và route cũ không phải đổi.)
/// </summary>
public class AiShiftSuggestionService
{
    private const int WorkloadWindowDays = 14;

    private readonly AppDbContext _context;

    public AiShiftSuggestionService(AppDbContext context)
    {
        _context = context;
    }

    public class SuggestionItem
    {
        public int GroupId { get; set; }
        public string GroupName { get; set; } = string.Empty;
        public string GroupType { get; set; } = string.Empty;
        public int MemberCount { get; set; }
        public int? CurrentStaffId { get; set; }
        public int? StaffId { get; set; }
        public string? StaffName { get; set; }
        public string? Reason { get; set; }
    }

    public class SuggestionResult
    {
        /// <summary>Luôn là "rules" (thuật toán theo quy tắc)</summary>
        public string Source { get; set; } = "rules";
        public string? Model { get; set; }
        public DateOnly PlanDate { get; set; }
        public List<SuggestionItem> Suggestions { get; set; } = new();
        public List<string> Notes { get; set; } = new();
    }

    private record StaffCandidate(string Code, int UserId, string FullName, int WorkDays, int RecentSupportDays);
    private record GroupInfo(int GroupId, string GroupName, string GroupType, int MemberCount, int? StaffId);

    public async Task<ApiResponse<SuggestionResult>> SuggestAsync(int planId, CancellationToken ct = default)
    {
        var plan = await _context.DailySchedulePlans.AsNoTracking().FirstOrDefaultAsync(p => p.PlanId == planId, ct);
        if (plan == null) return ApiResponse<SuggestionResult>.Fail("Không tìm thấy kế hoạch.");

        var groups = await _context.DailyCareGroups.AsNoTracking()
            .Where(g => g.PlanId == planId)
            .Select(g => new GroupInfo(g.GroupId, g.GroupName, g.GroupType, g.Members.Count, g.StaffId))
            .ToListAsync(ct);
        groups = groups.Where(g => g.MemberCount > 0).OrderByDescending(g => g.GroupType == "Support").ThenByDescending(g => g.MemberCount).ToList();
        if (groups.Count == 0)
            return ApiResponse<SuggestionResult>.Fail("Kế hoạch chưa có nhóm nào có người cao tuổi. Hãy hoàn tất bước 1–2 trước.");

        var staff = await LoadAvailableStaffAsync(plan.PlanDate, ct);
        if (staff.Count == 0)
            return ApiResponse<SuggestionResult>.Fail("Không có nhân viên đi làm ngày này (bước 3).");

        var result = new SuggestionResult { PlanDate = plan.PlanDate };
        if (staff.Count < groups.Count)
            result.Notes.Add($"Thiếu nhân sự: {groups.Count} nhóm nhưng chỉ {staff.Count} nhân viên đi làm.");

        var picks = RulePicks(groups, staff);
        foreach (var g in groups)
        {
            var item = new SuggestionItem
            {
                GroupId = g.GroupId, GroupName = g.GroupName, GroupType = g.GroupType,
                MemberCount = g.MemberCount, CurrentStaffId = g.StaffId
            };
            if (picks.TryGetValue(g.GroupId, out var pick))
            {
                var s = staff.First(x => x.Code == pick.Code);
                item.StaffId = s.UserId;
                item.StaffName = s.FullName;
                item.Reason = pick.Reason;
            }
            result.Suggestions.Add(item);
        }

        return ApiResponse<SuggestionResult>.Ok(result, "Đã có gợi ý phân ca theo quy tắc. Vui lòng xem lại trước khi áp dụng.");
    }

    private async Task<List<StaffCandidate>> LoadAvailableStaffAsync(DateOnly date, CancellationToken ct)
    {
        var users = await _context.Users.AsNoTracking()
            .Where(u => u.IsActive && u.Roles.Any(r => r.RoleName == "Staff"))
            .Select(u => new { u.UserId, u.FullName })
            .ToListAsync(ct);
        var schedules = await _context.StaffSchedules.AsNoTracking()
            .Where(s => s.WorkDate == date)
            .ToDictionaryAsync(s => s.StaffId, s => s.Availability ?? (s.IsWorking ? "Working" : "Off"), ct);
        var since = date.AddDays(-WorkloadWindowDays);
        var history = await _context.DailyCareGroups.AsNoTracking()
            .Where(g => g.StaffId != null && g.Plan.PlanDate >= since && g.Plan.PlanDate < date)
            .Select(g => new { StaffId = g.StaffId!.Value, g.Plan.PlanDate, g.GroupType })
            .ToListAsync(ct);

        return users
            .Where(u => !schedules.TryGetValue(u.UserId, out var a) || a == "Working")
            .OrderBy(u => u.UserId)
            .Select((u, i) => new StaffCandidate(
                $"S{i + 1}", u.UserId, u.FullName,
                history.Where(h => h.StaffId == u.UserId).Select(h => h.PlanDate).Distinct().Count(),
                history.Where(h => h.StaffId == u.UserId && h.GroupType == "Support").Select(h => h.PlanDate).Distinct().Count()))
            .ToList();
    }

    /// <summary>Quy tắc: nhóm Support và nhóm đông trước; giao cho người ít ngày làm nhất trong 14 ngày (tránh dồn việc).</summary>
    private static Dictionary<int, (string Code, string Reason)> RulePicks(List<GroupInfo> groups, List<StaffCandidate> staff)
    {
        var free = staff.OrderBy(s => s.WorkDays).ThenBy(s => s.RecentSupportDays).ToList();
        var picks = new Dictionary<int, (string, string)>();
        foreach (var g in groups)
        {
            var s = g.GroupType == "Support"
                ? free.OrderBy(x => x.RecentSupportDays).ThenBy(x => x.WorkDays).FirstOrDefault()
                : free.FirstOrDefault();
            if (s == null) break;
            free.Remove(s);
            picks[g.GroupId] = (s.Code, g.GroupType == "Support"
                ? $"Ít ca nhóm cần hỗ trợ gần đây ({s.RecentSupportDays} ngày), {s.WorkDays} ngày làm trong 14 ngày."
                : $"Khối lượng thấp: {s.WorkDays} ngày làm trong 14 ngày.");
        }
        return picks;
    }
}
