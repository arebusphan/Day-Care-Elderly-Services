using DayCareElderlyService.Models.Data;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Common;

/// <summary>Quyền theo chức vụ: Điều dưỡng trưởng / Bác sĩ trưởng (role vẫn là Staff).</summary>
public record StaffAccess(bool IsAdmin, bool IsManager, bool IsHeadDoctor, bool IsHeadNurse)
{
    public bool IsHead => IsHeadDoctor || IsHeadNurse;
    public bool SeesAllElderly => IsAdmin || IsHead;
    public bool CanManageMedicationPlans => IsAdmin || IsHeadDoctor;
    public bool CanDeleteIncident => IsAdmin || IsManager || IsHeadNurse;

    public static async Task<StaffAccess> LoadAsync(AppDbContext context, int userId)
    {
        var user = await context.Users.AsNoTracking()
            .Include(u => u.Roles)
            .Include(u => u.StaffProfile)
            .FirstOrDefaultAsync(u => u.UserId == userId && u.IsActive);
        if (user == null) return new StaffAccess(false, false, false, false);

        var roles = user.Roles.Select(r => r.RoleName).ToList();
        var position = user.StaffProfile?.Position;
        var isStaff = roles.Contains("Staff");
        return new StaffAccess(
            roles.Contains("Admin"),
            roles.Any(r => r is "Center" or "CenterManager"),
            isStaff && StaffTitles.IsHeadDoctor(position),
            isStaff && StaffTitles.IsHeadNurse(position));
    }

    /// <summary>Trả về thông báo lỗi nếu chức vụ không hợp lệ hoặc chức vụ trưởng đã có người giữ.</summary>
    public static async Task<string?> ValidatePositionAsync(AppDbContext context, string? position, int? userId)
    {
        if (string.IsNullOrWhiteSpace(position)) return null;
        var value = position.Trim();
        if (!StaffTitles.StandardPositions.Contains(value))
            return $"Chức vụ không hợp lệ. Chọn một trong: {string.Join(", ", StaffTitles.StandardPositions)}.";
        if (!StaffTitles.IsHead(value)) return null;

        var holder = await context.StaffProfiles.AsNoTracking()
            .Where(p => p.Position == value && p.UserId != (userId ?? 0))
            .Join(context.Users.Where(u => u.IsActive), p => p.UserId, u => u.UserId, (p, u) => u.FullName)
            .FirstOrDefaultAsync();
        return holder == null ? null : $"Chức vụ {value} đang do {holder} giữ. Hãy đổi chức vụ của người đó trước.";
    }
}
