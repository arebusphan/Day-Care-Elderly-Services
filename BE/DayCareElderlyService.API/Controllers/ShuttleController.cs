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
/// Dịch vụ đưa đón — bản gọn, chưa tính phí (góp ý GVHD).
/// Gia đình đăng ký (địa chỉ, chiều đón / trả / cả hai) → quản lý duyệt / từ chối → danh sách đưa đón mỗi ngày.
/// Nối với bàn giao tại nhà (HomeHandovers): nhân viên chỉ ghi "đã đón / đã trả" cho cụ có đăng ký đã duyệt.
/// </summary>
[ApiController]
[Route("api")]
public class ShuttleController : ControllerBase
{
    public const string Pending = "Pending";
    public const string Approved = "Approved";
    public const string Rejected = "Rejected";
    public const string Cancelled = "Cancelled";

    private readonly AppDbContext _context;

    public ShuttleController(AppDbContext context)
    {
        _context = context;
    }

    // ───────── DTOs ─────────

    public class CreateShuttleDto
    {
        [Range(1, int.MaxValue, ErrorMessage = "Vui lòng chọn người thân.")] public int ElderlyId { get; set; }
        [Required(ErrorMessage = "Vui lòng nhập địa chỉ đón / trả."), StringLength(300, MinimumLength = 5, ErrorMessage = "Địa chỉ từ 5 đến 300 ký tự.")]
        public string PickupAddress { get; set; } = string.Empty;
        [Required, RegularExpression("^(Pickup|Dropoff|Both)$", ErrorMessage = "Chọn đón sáng, trả chiều hoặc cả hai.")]
        public string Direction { get; set; } = "Both";
        public bool HasWheelchair { get; set; }
        public bool NeedsBoardingAssistance { get; set; }
        [StringLength(500, ErrorMessage = "Ghi chú tối đa 500 ký tự.")] public string? Notes { get; set; }
    }

    public class ReviewShuttleDto
    {
        public bool Approve { get; set; }
        [StringLength(500, ErrorMessage = "Ghi chú tối đa 500 ký tự.")] public string? Note { get; set; }
    }

    public class ShuttleDto
    {
        public int RegistrationId { get; set; }
        public int ElderlyId { get; set; }
        public string ElderlyName { get; set; } = string.Empty;
        public string RequestedByName { get; set; } = string.Empty;
        public string? RequestedByPhone { get; set; }
        public string PickupAddress { get; set; } = string.Empty;
        public string Direction { get; set; } = string.Empty;
        public bool HasWheelchair { get; set; }
        public bool NeedsBoardingAssistance { get; set; }
        public string? Notes { get; set; }
        public string Status { get; set; } = string.Empty;
        public string? ReviewedByName { get; set; }
        public DateTime? ReviewedAt { get; set; }
        public string? ReviewNote { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    public class ShuttleTodayDto
    {
        public int RegistrationId { get; set; }
        public int ElderlyId { get; set; }
        public string ElderlyName { get; set; } = string.Empty;
        public string PickupAddress { get; set; } = string.Empty;
        public string Direction { get; set; } = string.Empty;
        public bool HasWheelchair { get; set; }
        public bool NeedsBoardingAssistance { get; set; }
        public string? Notes { get; set; }
        public string? ContactName { get; set; }
        public string? ContactPhone { get; set; }
        /// <summary>"NotArrived" | "Present" | "CheckedOut"</summary>
        public string AttendanceState { get; set; } = "NotArrived";
        /// <summary>Trạng thái xác nhận lượt đón / trả hôm nay (null = chưa ghi)</summary>
        public string? PickupStatus { get; set; }
        public string? DropoffStatus { get; set; }
    }

    // ───────── Gia đình ─────────

    /// <summary>Đăng ký đưa đón của các cụ nhà mình (mới nhất trước)</summary>
    [HttpGet("family/shuttle")]
    [Authorize(Roles = "FamilyMember")]
    public async Task<IActionResult> MyRegistrations()
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse<List<ShuttleDto>>.Fail("Không xác thực được người dùng."));
        var list = await Project(_context.ShuttleRegistrations.AsNoTracking()
                .Where(s => _context.ElderlyFamilyRelationships.Any(r => r.ElderlyId == s.ElderlyId && r.FamilyMember.UserId == userId)))
            .OrderByDescending(s => s.CreatedAt).ToListAsync();
        return Ok(ApiResponse<List<ShuttleDto>>.Ok(list, "Lấy đăng ký đưa đón thành công."));
    }

    [HttpPost("family/shuttle")]
    [Authorize(Roles = "FamilyMember")]
    public async Task<IActionResult> Register([FromBody] CreateShuttleDto dto)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse<ShuttleDto>.Fail("Không xác thực được người dùng."));
        var linked = await _context.ElderlyFamilyRelationships.AnyAsync(r => r.ElderlyId == dto.ElderlyId && r.FamilyMember.UserId == userId);
        if (!linked) return StatusCode(403, ApiResponse<ShuttleDto>.Fail(AccessDenied.ElderlyMessage, AccessDenied.Errors));
        if (await _context.ShuttleRegistrations.AnyAsync(s => s.ElderlyId == dto.ElderlyId && (s.Status == Pending || s.Status == Approved)))
            return Conflict(ApiResponse<ShuttleDto>.Fail("Người thân đã có đăng ký đưa đón đang chờ duyệt hoặc đã duyệt. Hãy hủy đăng ký cũ trước."));

        var reg = new ShuttleRegistration
        {
            ElderlyId = dto.ElderlyId,
            RequestedBy = userId.Value,
            PickupAddress = dto.PickupAddress.Trim(),
            Direction = dto.Direction,
            HasWheelchair = dto.HasWheelchair,
            NeedsBoardingAssistance = dto.NeedsBoardingAssistance,
            Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim(),
            Status = Pending,
            CreatedAt = VietnamTime.Now
        };
        await _context.ShuttleRegistrations.AddAsync(reg);
        await _context.SaveChangesAsync();

        var elderlyName = await ElderlyNameAsync(reg.ElderlyId);
        await CareLogShared.NotifyManagersAsync(_context, "Đăng ký đưa đón mới",
            $"Gia đình cụ {elderlyName} đăng ký đưa đón ({DirectionLabel(reg.Direction)}), địa chỉ: {reg.PickupAddress}.",
            "Shuttle", nameof(ShuttleRegistration), reg.RegistrationId);
        await _context.SaveChangesAsync();

        return Ok(ApiResponse<ShuttleDto>.Ok(await LoadAsync(reg.RegistrationId), "Đã gửi đăng ký, trung tâm sẽ xem và duyệt."));
    }

    [HttpPost("family/shuttle/{id:int}/cancel")]
    [Authorize(Roles = "FamilyMember")]
    public async Task<IActionResult> Cancel(int id)
    {
        var userId = CurrentUserId();
        if (userId == null) return Unauthorized(ApiResponse<ShuttleDto>.Fail("Không xác thực được người dùng."));
        var reg = await _context.ShuttleRegistrations.FirstOrDefaultAsync(s => s.RegistrationId == id);
        var linked = reg != null && await _context.ElderlyFamilyRelationships.AnyAsync(r => r.ElderlyId == reg.ElderlyId && r.FamilyMember.UserId == userId);
        if (reg == null || !linked) return NotFound(ApiResponse<ShuttleDto>.Fail("Không tìm thấy đăng ký đưa đón."));
        if (reg.Status is not (Pending or Approved))
            return BadRequest(ApiResponse<ShuttleDto>.Fail("Đăng ký này đã kết thúc, không hủy được."));

        var wasApproved = reg.Status == Approved;
        reg.Status = Cancelled;
        await _context.SaveChangesAsync();
        if (wasApproved)
        {
            await CareLogShared.NotifyManagersAsync(_context, "Hủy đưa đón",
                $"Gia đình cụ {await ElderlyNameAsync(reg.ElderlyId)} đã hủy dịch vụ đưa đón.",
                "Shuttle", nameof(ShuttleRegistration), reg.RegistrationId);
            await _context.SaveChangesAsync();
        }
        return Ok(ApiResponse<ShuttleDto>.Ok(await LoadAsync(reg.RegistrationId), "Đã hủy đăng ký đưa đón."));
    }

    // ───────── Quản lý ─────────

    [HttpGet("center/shuttle")]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    public async Task<IActionResult> List([FromQuery] string? status)
    {
        var query = _context.ShuttleRegistrations.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(s => s.Status == status);
        var list = await Project(query)
            .OrderBy(s => s.Status == Pending ? 0 : s.Status == Approved ? 1 : 2).ThenByDescending(s => s.CreatedAt)
            .ToListAsync();
        return Ok(ApiResponse<List<ShuttleDto>>.Ok(list, "Lấy danh sách đăng ký đưa đón thành công."));
    }

    [HttpPost("center/shuttle/{id:int}/review")]
    [Authorize(Roles = "Center,CenterManager,Admin")]
    public async Task<IActionResult> Review(int id, [FromBody] ReviewShuttleDto dto)
    {
        var userId = CurrentUserId();
        var reg = await _context.ShuttleRegistrations.FirstOrDefaultAsync(s => s.RegistrationId == id);
        if (reg == null) return NotFound(ApiResponse<ShuttleDto>.Fail("Không tìm thấy đăng ký đưa đón."));
        if (reg.Status != Pending) return BadRequest(ApiResponse<ShuttleDto>.Fail("Chỉ duyệt được đăng ký đang chờ."));
        if (!dto.Approve && string.IsNullOrWhiteSpace(dto.Note))
            return BadRequest(ApiResponse<ShuttleDto>.Fail("Vui lòng ghi lý do từ chối để báo gia đình."));

        reg.Status = dto.Approve ? Approved : Rejected;
        reg.ReviewedBy = userId;
        reg.ReviewedAt = VietnamTime.Now;
        reg.ReviewNote = string.IsNullOrWhiteSpace(dto.Note) ? null : dto.Note.Trim();
        await _context.SaveChangesAsync();

        var elderlyName = await ElderlyNameAsync(reg.ElderlyId);
        await CareLogShared.NotifyFamilyAsync(_context, reg.ElderlyId,
            dto.Approve ? "Đăng ký đưa đón đã được duyệt" : "Đăng ký đưa đón bị từ chối",
            dto.Approve
                ? $"Trung tâm đã nhận đưa đón cụ {elderlyName} ({DirectionLabel(reg.Direction)}) tại {reg.PickupAddress}."
                    + (reg.ReviewNote == null ? string.Empty : $" Ghi chú: {reg.ReviewNote}")
                : $"Đăng ký đưa đón cụ {elderlyName} chưa được nhận. Lý do: {reg.ReviewNote}",
            "Shuttle", nameof(ShuttleRegistration), reg.RegistrationId);
        await _context.SaveChangesAsync();

        return Ok(ApiResponse<ShuttleDto>.Ok(await LoadAsync(reg.RegistrationId), dto.Approve ? "Đã duyệt đăng ký." : "Đã từ chối đăng ký."));
    }

    /// <summary>
    /// Danh sách đưa đón hôm nay: cụ có đăng ký đã duyệt, trừ cụ gia đình báo vắng,
    /// kèm trạng thái điểm danh và bàn giao tại nhà. Nhân viên dùng để biết cụ nào được đón / trả bằng xe.
    /// </summary>
    [HttpGet("attendance/shuttle-today")]
    [Authorize(Roles = "Staff,Center,CenterManager,Admin")]
    public async Task<IActionResult> Today()
    {
        var today = VietnamTime.Today;
        var regs = await _context.ShuttleRegistrations.AsNoTracking()
            .Where(s => s.Status == Approved && s.Elderly.IsActive
                        && !_context.AbsenceReports.Any(a => a.ElderlyId == s.ElderlyId && a.AbsenceDate == today))
            .Select(s => new
            {
                s.RegistrationId, s.ElderlyId, ElderlyName = s.Elderly.FullName, s.PickupAddress, s.Direction, s.Notes,
                s.HasWheelchair, s.NeedsBoardingAssistance,
                ContactName = s.RequestedByNavigation.FullName, ContactPhone = s.RequestedByNavigation.PhoneNumber
            })
            .ToListAsync();
        var ids = regs.Select(r => r.ElderlyId).ToList();
        var attendance = await _context.AttendanceRecords.AsNoTracking()
            .Where(a => ids.Contains(a.ElderlyId) && a.AttendanceDate == today)
            .ToDictionaryAsync(a => a.ElderlyId, a => a.CheckOutAt != null ? "CheckedOut" : a.CheckInAt != null ? "Present" : "NotArrived");
        var handovers = await _context.HomeHandovers.AsNoTracking()
            .Where(h => ids.Contains(h.ElderlyId) && h.HandoverDate == today)
            .Select(h => new { h.ElderlyId, h.Direction, h.ConfirmStatus })
            .ToListAsync();

        var list = regs.OrderBy(r => r.ElderlyName).Select(r => new ShuttleTodayDto
        {
            RegistrationId = r.RegistrationId,
            ElderlyId = r.ElderlyId,
            ElderlyName = r.ElderlyName,
            PickupAddress = r.PickupAddress,
            Direction = r.Direction,
            Notes = r.Notes,
            HasWheelchair = r.HasWheelchair,
            NeedsBoardingAssistance = r.NeedsBoardingAssistance,
            ContactName = r.ContactName,
            ContactPhone = r.ContactPhone,
            AttendanceState = attendance.GetValueOrDefault(r.ElderlyId, "NotArrived"),
            PickupStatus = handovers.FirstOrDefault(h => h.ElderlyId == r.ElderlyId && h.Direction == "Pickup")?.ConfirmStatus,
            DropoffStatus = handovers.FirstOrDefault(h => h.ElderlyId == r.ElderlyId && h.Direction == "Dropoff")?.ConfirmStatus,
        }).ToList();
        return Ok(ApiResponse<List<ShuttleTodayDto>>.Ok(list, "Lấy danh sách đưa đón hôm nay thành công."));
    }

    // ───────── helpers ─────────

    private static IQueryable<ShuttleDto> Project(IQueryable<ShuttleRegistration> q) => q.Select(s => new ShuttleDto
    {
        RegistrationId = s.RegistrationId,
        ElderlyId = s.ElderlyId,
        ElderlyName = s.Elderly.FullName,
        RequestedByName = s.RequestedByNavigation.FullName,
        RequestedByPhone = s.RequestedByNavigation.PhoneNumber,
        PickupAddress = s.PickupAddress,
        Direction = s.Direction,
        HasWheelchair = s.HasWheelchair,
        NeedsBoardingAssistance = s.NeedsBoardingAssistance,
        Notes = s.Notes,
        Status = s.Status,
        ReviewedByName = s.ReviewedByNavigation == null ? null : s.ReviewedByNavigation.FullName,
        ReviewedAt = s.ReviewedAt,
        ReviewNote = s.ReviewNote,
        CreatedAt = s.CreatedAt
    });

    private Task<ShuttleDto> LoadAsync(int id) =>
        Project(_context.ShuttleRegistrations.AsNoTracking().Where(s => s.RegistrationId == id)).FirstAsync();

    private async Task<string> ElderlyNameAsync(int elderlyId) =>
        await _context.ElderlyMembers.Where(e => e.ElderlyId == elderlyId).Select(e => e.FullName).FirstOrDefaultAsync() ?? "người cao tuổi";

    private static string DirectionLabel(string d) => d switch
    {
        "Pickup" => "chỉ đón buổi sáng",
        "Dropoff" => "chỉ trả buổi chiều",
        _ => "đón sáng và trả chiều"
    };

    private int? CurrentUserId() =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"), out var id) ? id : null;
}
