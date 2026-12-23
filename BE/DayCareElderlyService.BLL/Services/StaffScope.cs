using DayCareElderlyService.Models.Data;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// BR-33 / SR-39: nguồn duy nhất để biết hôm nay nhân viên được phân chăm cụ nào.
/// Điểm danh (check-in/out), "Nhóm của tôi" và Carelog đều dùng hàm này để không bị lệch nhau.
/// Chỉ tính kế hoạch đã công bố (Published / Confirmed); bản nháp không phân cụ cho ai.
/// Cụ được phân = thành viên nhóm do nhân viên phụ trách + phân công trực tiếp.
/// </summary>
public static class StaffScope
{
    public static readonly string[] ActivePlanStatuses = { "Published", "Confirmed" };

    public static async Task<HashSet<int>> GetAssignedElderlyIdsAsync(AppDbContext context, int staffId, DateOnly date)
    {
        // Nghỉ (kể cả đột xuất) thì không còn phụ trách cụ nào trong ngày
        var off = await context.StaffSchedules.AnyAsync(x => x.StaffId == staffId && x.WorkDate == date
            && (!x.IsWorking || x.Availability == "Off" || x.Availability == "Leave"));
        if (off)
        {
            return new HashSet<int>();
        }

        var planIds = await context.DailySchedulePlans
            .Where(p => p.PlanDate == date && ActivePlanStatuses.Contains(p.Status))
            .Select(p => p.PlanId)
            .ToListAsync();

        if (planIds.Count == 0)
        {
            return new HashSet<int>();
        }

        var viaGroups = await context.CareGroupMembers
            .Where(m => planIds.Contains(m.Group.PlanId) && m.Group.StaffId == staffId)
            .Select(m => m.ElderlyId)
            .ToListAsync();

        var viaAssignments = await context.StaffCareAssignments
            .Where(a => planIds.Contains(a.PlanId) && a.StaffId == staffId)
            .Select(a => a.ElderlyId)
            .ToListAsync();

        return viaGroups.Concat(viaAssignments).ToHashSet();
    }

    public const string NotAssignedMessage =
        "Người cao tuổi này không thuộc nhóm bạn được phân công hôm nay. Chỉ nhân viên phụ trách mới được điểm danh.";
}
