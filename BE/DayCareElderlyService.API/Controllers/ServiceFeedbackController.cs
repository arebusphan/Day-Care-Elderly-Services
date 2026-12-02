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
/// Gia đình đánh giá dịch vụ (góp ý GVHD): mỗi tháng 1 phiếu / cụ / người nhà gồm mức độ hài lòng chung,
/// 4 tiêu chí (chăm sóc, ăn uống, thái độ, vệ sinh), nhận xét và chấm sao nhân viên đã chăm cụ 30 ngày qua.
/// Sửa được trong tháng hiện tại. Phiếu hài lòng chung ≤ 2 sao → báo quản lý ngay.
/// Quản lý xem tổng hợp theo tháng: điểm trung bình, theo nhân viên, danh sách nhận xét.
/// </summary>
[ApiController]
[Route("api")]
public class ServiceFeedbackController : ControllerBase
{
    private const int StaffWindowDays = 30;
    private const int LowRating = 2;
    private readonly AppDbContext _context;

    public ServiceFeedbackController(AppDbContext context)
    {
        _context = context;
    }

    // ───────── DTOs ─────────

    public class StaffRatingInput
    {
        [Range(1, int.MaxValue)] public int StaffId { get; set; }
        [Range(1, 5, ErrorMessage = "Số sao nhân viên phải từ 1 đến 5.")] public int Stars { get; set; }
        [StringLength(500, ErrorMessage = "Nhận xét nhân viên tối đa 500 ký tự.")] public string? Comment { get; set; }
    }

    public class SaveFeedbackDto
    {
        [Range(1, int.MaxValue, ErrorMessage = "Vui lòng chọn người thân.")] public int ElderlyId { get; set; }
        [Range(1, 5, ErrorMessage = "Mức độ hài lòng chung phải từ 1 đến 5 sao.")] public int OverallRating { get; set; }
        [Range(1, 5, ErrorMessage = "Điểm chăm sóc phải từ 1 đến 5 sao.")] public int CareRating { get; set; }
        [Range(1, 5, ErrorMessage = "Điểm ăn uống phải từ 1 đến 5 sao.")] public int MealRating { get; set; }
        [Range(1, 5, ErrorMessage = "Điểm thái độ phục vụ phải từ 1 đến 5 sao.")] public int AttitudeRating { get; set; }
        [Range(1, 5, ErrorMessage = "Điểm vệ sinh phải từ 1 đến 5 sao.")] public int HygieneRating { get; set; }
        [StringLength(1000, ErrorMessage = "Nhận xét tối đa 1000 ký tự.")] public string? Comment { get; set; }
        public List<StaffRatingInput> StaffRatings { get; set; } = new();
    }

    public class StaffCandidateDto
    {
        public int StaffId { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string? Position { get; set; }
    }

    public class StaffRatingDto
    {
        public int StaffId { get; set; }
        public string StaffName { get; set; } = string.Empty;
        public int Stars { get; set; }
        public string? Comment { get; set; }
    }

    public class FeedbackDto
    {
        public int FeedbackId { get; set; }
        public int ElderlyId { get; set; }
        public string ElderlyName { get; set; } = string.Empty;
        public string FamilyName { get; set; } = string.Empty;
        public string Month { get; set; } = string.Empty;
        public int OverallRating { get; set; }
        public int CareRating { get; set; }
        public int MealRating { get; set; }
        public int AttitudeRating { get; set; }
        public int HygieneRating { get; set; }
        public string? Comment { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? UpdatedAt { get; set; }
        public List<StaffRatingDto> StaffRatings { get; set; } = new();
    }

    public class FamilyFeedbackPageDto
    {
        public string Month { get; set; } = string.Empty;
        /// <summary>Chỉ tháng hiện tại mới gửi / sửa được</summary>
        public bool Editable { get; set; }
        public FeedbackDto? Feedback { get; set; }
        public List<StaffCandidateDto> StaffCandidates { get; set; } = new();
    }

    public class StaffSummaryDto
    {
        public int StaffId { get; set; }
        public string StaffName { get; set; } = string.Empty;
        public string? Position { get; set; }
        public double AverageStars { get; set; }
        public int RatingCount { get; set; }
    }

    public class FeedbackSummaryDto
    {
        public string Month { get; set; } = string.Empty;
        public int FeedbackCount { get; set; }
        public double? AverageOverall { get; set; }
        public double? AverageCare { get; set; }
        public double? AverageMeal { get; set; }
        public double? AverageAttitude { get; set; }
        public double? AverageHygiene { get; set; }
        /// <summary>Số phiếu theo mức hài lòng chung 1..5 (index 0 = 1 sao)</summary>
        public int[] OverallDistribution { get; set; } = new int[5];
        public int LowRatingCount { get; set; }
        public List<StaffSummaryDto> Staff { get; set; } = new();
    }

    // ───────── Gia đình ─────────

    /// <summary>Phiếu đánh giá của tháng (mặc định tháng này) + danh sách nhân viên được chấm</summary>
    [HttpGet("family/feedback")]
    [Authorize(Roles = "FamilyMember")]
    public async Task<IActionResult> GetMine([FromQuery] int elderlyId, [FromQuery] string? month)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse<FamilyFeedbackPageDto>.Fail("Không xác thực được người dùng."));
        if (!await IsLinkedAsync(userId.Value, elderlyId))
            return StatusCode(403, ApiResponse<FamilyFeedbackPageDto>.Fail(AccessDenied.ElderlyMessage, AccessDenied.Errors));
        if (!TryParseMonth(month, out var m))
            return BadRequest(ApiResponse<FamilyFeedbackPageDto>.Fail("Tháng không hợp lệ (dạng yyyy-MM)."));

        var fb = await LoadQuery().FirstOrDefaultAsync(f => f.ElderlyId == elderlyId && f.FamilyUserId == userId && f.Month == m);
        var page = new FamilyFeedbackPageDto
        {
            Month = m.ToString("yyyy-MM"),
            Editable = m == CurrentMonth(),
            Feedback = fb == null ? null : ToDto(fb),
            StaffCandidates = await StaffCandidatesAsync(elderlyId),
        };
        return Ok(ApiResponse<FamilyFeedbackPageDto>.Ok(page, "Lấy phiếu đánh giá thành công."));
    }

    /// <summary>Gửi / sửa phiếu đánh giá của tháng hiện tại</summary>
    [HttpPut("family/feedback")]
    [Authorize(Roles = "FamilyMember")]
    public async Task<IActionResult> SaveMine([FromBody] SaveFeedbackDto dto)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse<FeedbackDto>.Fail("Không xác thực được người dùng."));
        if (!await IsLinkedAsync(userId.Value, dto.ElderlyId))
            return StatusCode(403, ApiResponse<FeedbackDto>.Fail(AccessDenied.ElderlyMessage, AccessDenied.Errors));

        // Chỉ chấm nhân viên đã chăm cụ trong 30 ngày qua, mỗi người một lần
        var allowed = (await StaffCandidatesAsync(dto.ElderlyId)).Select(s => s.StaffId).ToHashSet();
        if (dto.StaffRatings.GroupBy(s => s.StaffId).Any(g => g.Count() > 1))
            return BadRequest(ApiResponse<FeedbackDto>.Fail("Mỗi nhân viên chỉ chấm một lần."));
        if (dto.StaffRatings.Any(s => !allowed.Contains(s.StaffId)))
            return BadRequest(ApiResponse<FeedbackDto>.Fail("Chỉ chấm được nhân viên đã chăm sóc người thân của bạn trong 30 ngày qua."));

        var month = CurrentMonth();
        var now = VietnamTime.Now;
        var fb = await _context.ServiceFeedbacks.Include(f => f.StaffRatings)
            .FirstOrDefaultAsync(f => f.ElderlyId == dto.ElderlyId && f.FamilyUserId == userId && f.Month == month);
        var wasLow = fb != null && fb.OverallRating <= LowRating;
        var isNew = fb == null;
        if (fb == null)
        {
            fb = new ServiceFeedback { ElderlyId = dto.ElderlyId, FamilyUserId = userId.Value, Month = month, CreatedAt = now };
            await _context.ServiceFeedbacks.AddAsync(fb);
        }
        else
        {
            fb.UpdatedAt = now;
            _context.ServiceFeedbackStaffRatings.RemoveRange(fb.StaffRatings);
            fb.StaffRatings.Clear();
        }

        fb.OverallRating = dto.OverallRating;
        fb.CareRating = dto.CareRating;
        fb.MealRating = dto.MealRating;
        fb.AttitudeRating = dto.AttitudeRating;
        fb.HygieneRating = dto.HygieneRating;
        fb.Comment = string.IsNullOrWhiteSpace(dto.Comment) ? null : dto.Comment.Trim();
        foreach (var s in dto.StaffRatings)
            fb.StaffRatings.Add(new ServiceFeedbackStaffRating
            {
                StaffId = s.StaffId, Stars = s.Stars, Comment = string.IsNullOrWhiteSpace(s.Comment) ? null : s.Comment.Trim()
            });
        await _context.SaveChangesAsync();

        // Hài lòng thấp (mới gửi, hoặc vừa hạ xuống ≤ 2) → báo quản lý để liên hệ gia đình
        if (fb.OverallRating <= LowRating && (isNew || !wasLow))
        {
            var elderlyName = await _context.ElderlyMembers.Where(e => e.ElderlyId == fb.ElderlyId).Select(e => e.FullName).FirstAsync();
            await CareLogShared.NotifyManagersAsync(_context, "Gia đình chưa hài lòng",
                $"Phiếu đánh giá tháng {month:MM/yyyy} của gia đình cụ {elderlyName}: {fb.OverallRating}/5 sao."
                    + (fb.Comment == null ? string.Empty : $" Nhận xét: {fb.Comment}"),
                "Feedback", nameof(ServiceFeedback), fb.FeedbackId);
            await _context.SaveChangesAsync();
        }

        var saved = await LoadQuery().FirstAsync(f => f.FeedbackId == fb.FeedbackId);
        return Ok(ApiResponse<FeedbackDto>.Ok(ToDto(saved), isNew ? "Cảm ơn bạn đã gửi đánh giá." : "Đã cập nhật đánh giá."));
    }

    // ───────── Quản lý ─────────

    [HttpGet("center/feedback/summary")]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    public async Task<IActionResult> Summary([FromQuery] string? month)
    {
        if (!TryParseMonth(month, out var m))
            return BadRequest(ApiResponse<FeedbackSummaryDto>.Fail("Tháng không hợp lệ (dạng yyyy-MM)."));

        var list = await _context.ServiceFeedbacks.AsNoTracking().Where(f => f.Month == m)
            .Select(f => new { f.OverallRating, f.CareRating, f.MealRating, f.AttitudeRating, f.HygieneRating })
            .ToListAsync();
        var staff = await _context.ServiceFeedbackStaffRatings.AsNoTracking()
            .Where(r => r.Feedback.Month == m)
            .GroupBy(r => new { r.StaffId, r.Staff.FullName })
            .Select(g => new { g.Key.StaffId, g.Key.FullName, Avg = g.Average(x => (double)x.Stars), Count = g.Count() })
            .ToListAsync();
        var staffIds = staff.Select(s => s.StaffId).ToList();
        var positions = await _context.StaffProfiles.AsNoTracking().Where(p => staffIds.Contains(p.UserId))
            .ToDictionaryAsync(p => p.UserId, p => p.Position);

        static double? Avg(IEnumerable<int> xs) => xs.Any() ? Math.Round(xs.Average(), 2) : null;
        var dist = new int[5];
        foreach (var f in list) dist[f.OverallRating - 1]++;
        var summary = new FeedbackSummaryDto
        {
            Month = m.ToString("yyyy-MM"),
            FeedbackCount = list.Count,
            AverageOverall = Avg(list.Select(f => f.OverallRating)),
            AverageCare = Avg(list.Select(f => f.CareRating)),
            AverageMeal = Avg(list.Select(f => f.MealRating)),
            AverageAttitude = Avg(list.Select(f => f.AttitudeRating)),
            AverageHygiene = Avg(list.Select(f => f.HygieneRating)),
            OverallDistribution = dist,
            LowRatingCount = list.Count(f => f.OverallRating <= LowRating),
            Staff = staff.OrderByDescending(s => s.Avg).ThenByDescending(s => s.Count)
                .Select(s => new StaffSummaryDto
                {
                    StaffId = s.StaffId, StaffName = s.FullName, Position = positions.GetValueOrDefault(s.StaffId),
                    AverageStars = Math.Round(s.Avg, 2), RatingCount = s.Count
                }).ToList(),
        };
        return Ok(ApiResponse<FeedbackSummaryDto>.Ok(summary, "Lấy tổng hợp đánh giá thành công."));
    }

    [HttpGet("center/feedback")]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    public async Task<IActionResult> List([FromQuery] string? month)
    {
        if (!TryParseMonth(month, out var m))
            return BadRequest(ApiResponse<List<FeedbackDto>>.Fail("Tháng không hợp lệ (dạng yyyy-MM)."));
        var list = await LoadQuery().Where(f => f.Month == m)
            .OrderBy(f => f.OverallRating).ThenByDescending(f => f.UpdatedAt ?? f.CreatedAt)
            .ToListAsync();
        return Ok(ApiResponse<List<FeedbackDto>>.Ok(list.Select(ToDto).ToList(), "Lấy danh sách đánh giá thành công."));
    }

    // ───────── helpers ─────────

    private IQueryable<ServiceFeedback> LoadQuery() => _context.ServiceFeedbacks.AsNoTracking()
        .Include(f => f.Elderly).Include(f => f.FamilyUser)
        .Include(f => f.StaffRatings).ThenInclude(r => r.Staff);

    private static FeedbackDto ToDto(ServiceFeedback f) => new()
    {
        FeedbackId = f.FeedbackId,
        ElderlyId = f.ElderlyId,
        ElderlyName = f.Elderly.FullName,
        FamilyName = f.FamilyUser.FullName,
        Month = f.Month.ToString("yyyy-MM"),
        OverallRating = f.OverallRating,
        CareRating = f.CareRating,
        MealRating = f.MealRating,
        AttitudeRating = f.AttitudeRating,
        HygieneRating = f.HygieneRating,
        Comment = f.Comment,
        CreatedAt = f.CreatedAt,
        UpdatedAt = f.UpdatedAt,
        StaffRatings = f.StaffRatings.OrderBy(r => r.Staff.FullName)
            .Select(r => new StaffRatingDto { StaffId = r.StaffId, StaffName = r.Staff.FullName, Stars = r.Stars, Comment = r.Comment })
            .ToList(),
    };

    /// <summary>Nhân viên (role Staff) đã được phân chăm cụ trong 30 ngày qua (kế hoạch ngày + nhóm chăm sóc)</summary>
    private async Task<List<StaffCandidateDto>> StaffCandidatesAsync(int elderlyId)
    {
        var today = VietnamTime.Today;
        var from = today.AddDays(-StaffWindowDays);
        var viaAssign = await _context.StaffCareAssignments.AsNoTracking()
            .Where(a => a.ElderlyId == elderlyId && a.Plan.PlanDate >= from && a.Plan.PlanDate <= today)
            .Select(a => a.StaffId).ToListAsync();
        var viaGroups = await _context.CareGroupMembers.AsNoTracking()
            .Where(m => m.ElderlyId == elderlyId && m.Group.StaffId != null && m.Group.Plan.PlanDate >= from && m.Group.Plan.PlanDate <= today)
            .Select(m => m.Group.StaffId!.Value).ToListAsync();
        var ids = viaAssign.Concat(viaGroups).Distinct().ToList();
        if (ids.Count == 0) return new List<StaffCandidateDto>();

        var users = await _context.Users.AsNoTracking()
            .Where(u => ids.Contains(u.UserId) && u.Roles.Any(r => r.RoleName == "Staff"))
            .Select(u => new { u.UserId, u.FullName })
            .ToListAsync();
        var positions = await _context.StaffProfiles.AsNoTracking().Where(p => ids.Contains(p.UserId))
            .ToDictionaryAsync(p => p.UserId, p => p.Position);
        return users.OrderBy(u => u.FullName)
            .Select(u => new StaffCandidateDto { StaffId = u.UserId, FullName = u.FullName, Position = positions.GetValueOrDefault(u.UserId) })
            .ToList();
    }

    private Task<bool> IsLinkedAsync(int userId, int elderlyId) =>
        _context.ElderlyFamilyRelationships.AnyAsync(r => r.ElderlyId == elderlyId && r.FamilyMember.UserId == userId);

    private static DateOnly CurrentMonth()
    {
        var t = VietnamTime.Today;
        return new DateOnly(t.Year, t.Month, 1);
    }

    private static bool TryParseMonth(string? text, out DateOnly month)
    {
        month = CurrentMonth();
        if (string.IsNullOrWhiteSpace(text)) return true;
        if (DateOnly.TryParseExact(text.Trim() + "-01", "yyyy-MM-dd", out var d))
        {
            month = new DateOnly(d.Year, d.Month, 1);
            return true;
        }
        return false;
    }

    private int? CurrentUserId() =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"), out var id) ? id : null;
}
