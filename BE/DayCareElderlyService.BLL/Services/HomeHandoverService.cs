using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.Attendance;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// Bàn giao cụ tại nhà khi đi xe đưa đón của trung tâm.
/// BR-HO-01: sáng nhân viên ghi "đã đón tại nhà" (trước khi cụ check-in); chiều ghi "đã trả về nhà" (sau khi check-out).
/// BR-HO-02: mỗi lượt gửi thông báo, gia đình xác nhận hoặc báo sai.
/// BR-HO-03: quá HomeHandover:AutoConfirmMinutes (mặc định 30 phút) không phản hồi → AutoConfirmed.
/// BR-HO-04: báo sai bắt buộc ghi lý do, cảnh báo ngay cho Quản lý và nhân viên bàn giao.
/// BR-HO-05: vẫn được báo sai sau khi đã tự xác nhận, trong cùng ngày bàn giao.
/// </summary>
public class HomeHandoverService : IHomeHandoverService
{
    public const string Pickup = "Pickup";
    public const string Dropoff = "Dropoff";
    public const string Pending = "Pending";
    public const string Confirmed = "Confirmed";
    public const string AutoConfirmed = "AutoConfirmed";
    public const string Disputed = "Disputed";

    private const int DefaultAutoConfirmMinutes = 30;

    private readonly AppDbContext _context;
    private readonly int _autoConfirmMinutes;

    public HomeHandoverService(AppDbContext context, IConfiguration configuration)
    {
        _context = context;
        var minutes = configuration.GetValue<int?>("HomeHandover:AutoConfirmMinutes") ?? DefaultAutoConfirmMinutes;
        _autoConfirmMinutes = minutes > 0 ? minutes : DefaultAutoConfirmMinutes;
    }

    public async Task<AttendanceActionResult<HomeHandoverDto>> CreateAsync(int userId, CreateHomeHandoverDto request)
    {
        var user = await _context.Users.Include(u => u.Roles).FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return Fail<HomeHandoverDto>(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        if (!user.IsActive) return Fail<HomeHandoverDto>(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        if (user.Roles?.Any(r => r.RoleName == "Staff") != true)
            return Fail<HomeHandoverDto>(403, "Chỉ nhân viên mới được ghi nhận đón / trả cụ tại nhà.");

        var elderly = await _context.ElderlyMembers.AsNoTracking().FirstOrDefaultAsync(e => e.ElderlyId == request.ElderlyId);
        if (elderly == null) return Fail<HomeHandoverDto>(404, "Không tìm thấy người cao tuổi.");
        if (!elderly.IsActive) return Fail<HomeHandoverDto>(400, "Hồ sơ người cao tuổi không còn hoạt động.");

        var today = VietnamTime.Today;
        var now = VietnamTime.Now;
        var isPickup = request.Direction == Pickup;

        // Chỉ cụ có đăng ký đưa đón đã duyệt, đúng chiều (đón sáng / trả chiều / cả hai)
        var shuttleDirection = await _context.ShuttleRegistrations
            .Where(s => s.ElderlyId == elderly.ElderlyId && s.Status == "Approved")
            .Select(s => s.Direction).FirstOrDefaultAsync();
        if (shuttleDirection == null)
            return Fail<HomeHandoverDto>(400, "Cụ chưa có đăng ký đưa đón được duyệt.");
        if (shuttleDirection != "Both" && shuttleDirection != request.Direction)
            return Fail<HomeHandoverDto>(400, isPickup
                ? "Đăng ký đưa đón của cụ không gồm đón buổi sáng."
                : "Đăng ký đưa đón của cụ không gồm trả buổi chiều.");

        if (await _context.AbsenceReports.AnyAsync(a => a.ElderlyId == elderly.ElderlyId && a.AbsenceDate == today))
            return Fail<HomeHandoverDto>(400, "Gia đình đã báo vắng hôm nay, không ghi nhận đón / trả được.");

        if (await _context.HomeHandovers.AnyAsync(h => h.ElderlyId == elderly.ElderlyId && h.HandoverDate == today && h.Direction == request.Direction))
            return Fail<HomeHandoverDto>(409, isPickup ? "Hôm nay đã ghi nhận đón cụ tại nhà." : "Hôm nay đã ghi nhận trả cụ về nhà.");

        var attendance = await _context.AttendanceRecords.AsNoTracking()
            .FirstOrDefaultAsync(a => a.ElderlyId == elderly.ElderlyId && a.AttendanceDate == today);
        if (isPickup && attendance?.CheckInAt != null)
            return Fail<HomeHandoverDto>(400, "Cụ đã check-in tại trung tâm, không ghi nhận đón tại nhà được nữa.");
        if (!isPickup && attendance?.CheckOutAt == null)
            return Fail<HomeHandoverDto>(400, "Cụ chưa được check-out khỏi trung tâm. Hãy check-out (giao cho xe đưa đón) trước.");

        var handover = new HomeHandover
        {
            ElderlyId = elderly.ElderlyId,
            HandoverDate = today,
            Direction = request.Direction,
            HandedAt = now,
            HandledBy = userId,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            ConfirmStatus = Pending,
            ConfirmDeadline = now.AddMinutes(_autoConfirmMinutes),
            CreatedAt = now
        };
        await _context.HomeHandovers.AddAsync(handover);
        await _context.SaveChangesAsync();

        await AuditLogWriter.WriteAsync(_context, userId, isPickup ? "HOME_PICKUP" : "HOME_DROPOFF", nameof(HomeHandover),
            handover.HandoverId.ToString(), new { handover.ElderlyId, handover.HandoverDate });

        var action = isPickup ? $"đã đón {elderly.FullName} tại nhà" : $"đã đưa {elderly.FullName} về đến nhà";
        await CareLogShared.NotifyFamilyAsync(_context, elderly.ElderlyId,
            isPickup ? "Xác nhận đã giao cụ cho xe đưa đón" : "Xác nhận đã nhận cụ về nhà",
            $"Nhân viên {user.FullName} {action} lúc {now:HH:mm}. Vui lòng xác nhận trước {handover.ConfirmDeadline:HH:mm}, "
                + "sau thời gian này hệ thống tự xác nhận.",
            "HomeHandover", nameof(HomeHandover), handover.HandoverId);
        await _context.SaveChangesAsync();

        return Ok(201, await LoadDtoAsync(handover.HandoverId), isPickup ? "Đã ghi nhận đón cụ tại nhà." : "Đã ghi nhận trả cụ về nhà.");
    }

    public async Task<AttendanceActionResult<List<HomeHandoverDto>>> GetForCenterAsync(DateOnly? date)
    {
        var day = date ?? VietnamTime.Today;
        var list = await Project(_context.HomeHandovers.AsNoTracking().Where(h => h.HandoverDate == day)).ToListAsync();
        return Ok(200, list, "Lấy danh sách bàn giao tại nhà thành công.");
    }

    public async Task<AttendanceActionResult<List<HomeHandoverDto>>> GetForFamilyAsync(int userId, DateOnly? date)
    {
        var day = date ?? VietnamTime.Today;
        var query = _context.HomeHandovers.AsNoTracking()
            .Where(h => h.HandoverDate == day
                        && _context.ElderlyFamilyRelationships.Any(r => r.ElderlyId == h.ElderlyId && r.FamilyMember.UserId == userId));
        return Ok(200, await Project(query).ToListAsync(), "Lấy danh sách bàn giao tại nhà thành công.");
    }

    public async Task<AttendanceActionResult<HomeHandoverDto>> ConfirmAsync(int userId, int handoverId, ConfirmHomeHandoverDto request)
    {
        var handover = await _context.HomeHandovers
            .Include(h => h.Elderly)
            .FirstOrDefaultAsync(h => h.HandoverId == handoverId);
        var linked = handover != null && await _context.ElderlyFamilyRelationships
            .AnyAsync(r => r.ElderlyId == handover.ElderlyId && r.FamilyMember.UserId == userId);
        if (handover == null || !linked)
            return Fail<HomeHandoverDto>(404, "Không tìm thấy lượt bàn giao hoặc bạn không có quyền xác nhận.");

        var now = VietnamTime.Now;

        // BR-HO-03: quá hạn mà job nền chưa kịp chạy → coi như đã tự xác nhận
        if (handover.ConfirmStatus == Pending && handover.ConfirmDeadline <= now)
        {
            handover.ConfirmStatus = AutoConfirmed;
            handover.ConfirmedAt = handover.ConfirmDeadline;
        }

        if (request.Agree)
        {
            if (handover.ConfirmStatus != Pending)
            {
                await _context.SaveChangesAsync();
                return Fail<HomeHandoverDto>(409, handover.ConfirmStatus == AutoConfirmed
                    ? "Đã quá hạn, hệ thống đã tự xác nhận lượt bàn giao này."
                    : "Lượt bàn giao này đã được phản hồi.");
            }

            handover.ConfirmStatus = Confirmed;
            handover.ConfirmedAt = now;
            handover.ConfirmedBy = userId;
            await _context.SaveChangesAsync();
            await AuditLogWriter.WriteAsync(_context, userId, "CONFIRM_HOME_HANDOVER", nameof(HomeHandover), handover.HandoverId.ToString(), new { handover.Direction });
            return Ok(200, await LoadDtoAsync(handover.HandoverId), "Cảm ơn bạn đã xác nhận.");
        }

        // Báo sai (BR-HO-04, BR-HO-05)
        if (string.IsNullOrWhiteSpace(request.Reason))
            return Fail<HomeHandoverDto>(400, "Vui lòng ghi rõ lý do báo sai.");
        if (handover.ConfirmStatus is not (Pending or AutoConfirmed) || handover.HandoverDate != VietnamTime.Today)
            return Fail<HomeHandoverDto>(409, "Lượt bàn giao này không còn báo sai được. Vui lòng liên hệ trung tâm.");

        handover.ConfirmStatus = Disputed;
        handover.ConfirmedAt = now;
        handover.ConfirmedBy = userId;
        handover.DisputeReason = request.Reason.Trim();
        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "DISPUTE_HOME_HANDOVER", nameof(HomeHandover), handover.HandoverId.ToString(),
            new { handover.Direction, handover.DisputeReason });

        var what = handover.Direction == Pickup ? "đón tại nhà" : "trả về nhà";
        var warn = $"Gia đình báo SAI lượt {what} của {handover.Elderly.FullName} lúc {handover.HandedAt:HH:mm}. Lý do: {handover.DisputeReason}";
        await CareLogShared.NotifyManagersAsync(_context, "Cảnh báo bàn giao tại nhà", warn, "HomeHandoverAlert", nameof(HomeHandover), handover.HandoverId);
        await CareLogShared.AddNotificationsAsync(_context, new[] { handover.HandledBy }, "Cảnh báo bàn giao tại nhà", warn,
            "HomeHandoverAlert", nameof(HomeHandover), handover.HandoverId);
        await _context.SaveChangesAsync();

        return Ok(200, await LoadDtoAsync(handover.HandoverId), "Đã gửi báo sai, trung tâm sẽ liên hệ bạn ngay.");
    }

    public async Task<int> AutoConfirmDueAsync(CancellationToken cancellationToken = default)
    {
        var now = VietnamTime.Now;
        var due = await _context.HomeHandovers
            .Include(h => h.Elderly)
            .Where(h => h.ConfirmStatus == Pending && h.ConfirmDeadline <= now)
            .ToListAsync(cancellationToken);
        if (due.Count == 0) return 0;

        foreach (var h in due)
        {
            h.ConfirmStatus = AutoConfirmed;
            h.ConfirmedAt = now;
            await CareLogShared.NotifyFamilyAsync(_context, h.ElderlyId, "Đã tự xác nhận bàn giao",
                $"Lượt {(h.Direction == Pickup ? "đón tại nhà" : "trả về nhà")} của {h.Elderly.FullName} lúc {h.HandedAt:HH:mm} "
                    + "đã được hệ thống tự xác nhận do quá hạn. Nếu có sai sót, bạn vẫn báo sai được trong hôm nay.",
                "HomeHandover", nameof(HomeHandover), h.HandoverId);
        }

        await _context.SaveChangesAsync(cancellationToken);
        return due.Count;
    }

    private static IQueryable<HomeHandoverDto> Project(IQueryable<HomeHandover> query) =>
        query.OrderBy(h => h.HandedAt).Select(h => new HomeHandoverDto
        {
            HandoverId = h.HandoverId,
            ElderlyId = h.ElderlyId,
            ElderlyName = h.Elderly.FullName,
            HandoverDate = h.HandoverDate,
            Direction = h.Direction,
            HandedAt = h.HandedAt,
            HandledBy = h.HandledBy,
            HandledByName = h.HandledByNavigation.FullName,
            Notes = h.Notes,
            ConfirmStatus = h.ConfirmStatus,
            ConfirmDeadline = h.ConfirmDeadline,
            ConfirmedAt = h.ConfirmedAt,
            ConfirmedByName = h.ConfirmedByNavigation == null ? null : h.ConfirmedByNavigation.FullName,
            DisputeReason = h.DisputeReason
        });

    private Task<HomeHandoverDto> LoadDtoAsync(int handoverId) =>
        Project(_context.HomeHandovers.AsNoTracking().Where(h => h.HandoverId == handoverId)).FirstAsync();

    private static AttendanceActionResult<T> Ok<T>(int status, T data, string message) =>
        new() { StatusCode = status, Body = ApiResponse<T>.Ok(data, message) };

    private static AttendanceActionResult<T> Fail<T>(int status, string message) =>
        new() { StatusCode = status, Body = ApiResponse<T>.Fail(message) };
}
