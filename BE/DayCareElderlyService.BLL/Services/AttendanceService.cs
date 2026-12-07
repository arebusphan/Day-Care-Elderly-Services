using System.Text.Json;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.Attendance;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

public class AttendanceService : IAttendanceService
{
    private const string DuplicateMessage = "Người cao tuổi đã được điểm danh trong ngày hôm nay.";
    private const string NoValidRegistrationMessage =
        "Người cao tuổi không có đăng ký dịch vụ hợp lệ cho ngày hôm nay. Không thể check-in.";
    private const string NotAssignedMessage =
        "Người cao tuổi này không thuộc nhóm bạn phụ trách hôm nay. Chỉ nhân viên được phân công mới được điểm danh.";
    private const string NotScheduledMessage =
        "Bạn không được phân lịch làm việc hôm nay nên không thể điểm danh.";

    private readonly AppDbContext _context;

    public AttendanceService(AppDbContext context)
    {
        _context = context;
    }

    public async Task<AttendanceActionResult<CheckInResponseDto>> CheckInAsync(int userId, CheckInRequestDto request)
    {
        var user = await _context.Users
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId);

        if (user == null)
        {
            return FailCheckIn(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        }

        if (!user.IsActive)
        {
            return FailCheckIn(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        }

        var isStaff = HasRole(user, "Staff");

        var elderly = await _context.ElderlyMembers
            .FirstOrDefaultAsync(e => e.ElderlyId == request.ElderlyId);

        if (elderly == null)
        {
            return FailCheckIn(400, "Không tìm thấy người cao tuổi.");
        }

        // BR-32 / SR-41: chỉ nhân viên chăm sóc được điểm danh; gia đình chỉ xem
        if (!isStaff)
            return FailCheckIn(403, "Chỉ nhân viên chăm sóc mới được điểm danh vào.");

        if (!elderly.IsActive)
        {
            return FailCheckIn(400, "Hồ sơ người cao tuổi không còn hoạt động.");
        }

        var today = VietnamTime.Today;
        var now = VietnamTime.Now;

        var assignError = await EnsureStaffCanAttendAsync(user, request.ElderlyId, today);
        if (assignError != null)
            return FailCheckIn(403, assignError);

        var existed = await _context.AttendanceRecords
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.ElderlyId == request.ElderlyId && a.AttendanceDate == today);

        if (existed != null)
        {
            return ConflictCheckIn();
        }

        var registration = await FindValidRegistrationForDateAsync(request.ElderlyId, today);
        if (registration == null)
        {
            return FailCheckIn(400, NoValidRegistrationMessage);
        }

        var record = new AttendanceRecord
        {
            ElderlyId = request.ElderlyId,
            RegistrationId = registration.RegistrationId,
            AttendanceDate = today,
            Status = "Present",
            CheckInAt = now,
            CheckInTime = TimeOnly.FromDateTime(now),
            CheckedInBy = userId,
            CreatedAt = now
        };

        await _context.AttendanceRecords.AddAsync(record);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (IsDuplicateAttendance(ex))
        {
            _context.ChangeTracker.Clear();
            return ConflictCheckIn();
        }

        await AuditLogWriter.WriteAsync(_context, userId, "CHECK_IN", nameof(AttendanceRecord), record.AttendanceId.ToString(), new
        {
            record.ElderlyId,
            record.RegistrationId,
            record.AttendanceDate
        });

        // WF-02 / SRS 3.6.1: báo gia đình khi cụ đến trung tâm
        await CareLogShared.NotifyFamilyAsync(_context, elderly.ElderlyId,
            $"{elderly.FullName} đã đến trung tâm",
            $"Điểm danh vào lúc {now:HH:mm} ngày {now:dd/MM/yyyy}.",
            "Attendance", nameof(AttendanceRecord), record.AttendanceId);
        await _context.SaveChangesAsync();

        return new AttendanceActionResult<CheckInResponseDto>
        {
            StatusCode = 200,
            Body = ApiResponse<CheckInResponseDto>.Ok(MapCheckIn(record), "Check-in thành công.")
        };
    }

    public async Task<AttendanceActionResult<CheckOutResponseDto>> CheckOutAsync(int userId, CheckOutRequestDto request)
    {
        var user = await _context.Users
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId);

        if (user == null)
        {
            return FailCheckOut(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        }

        if (!user.IsActive)
        {
            return FailCheckOut(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        }

        // BR-32 / SR-41: chỉ nhân viên chăm sóc được điểm danh ra; gia đình chỉ xem
        if (!HasRole(user, "Staff"))
            return FailCheckOut(403, "Chỉ nhân viên chăm sóc mới được điểm danh ra.");

        var elderlyExists = await _context.ElderlyMembers
            .AsNoTracking()
            .AnyAsync(e => e.ElderlyId == request.ElderlyId);

        if (!elderlyExists)
        {
            return FailCheckOut(404, "Không tìm thấy người cao tuổi.");
        }

        var today = VietnamTime.Today;
        var now = VietnamTime.Now;

        var assignError = await EnsureStaffCanAttendAsync(user, request.ElderlyId, today);
        if (assignError != null)
            return FailCheckOut(403, assignError);

        var record = await _context.AttendanceRecords
            .FirstOrDefaultAsync(a => a.ElderlyId == request.ElderlyId && a.AttendanceDate == today);

        if (record == null || record.CheckInAt == null)
        {
            return FailCheckOut(400, "Người cao tuổi chưa được check-in trong ngày hôm nay. Không thể check-out.");
        }

        if (record.CheckOutAt != null)
        {
            return FailCheckOut(409, "Người cao tuổi đã được check-out trong ngày hôm nay.");
        }

        if (now < record.CheckInAt.Value)
        {
            return FailCheckOut(400, "Thời gian check-out không hợp lệ (phải sau hoặc bằng thời gian check-in).");
        }

        // BR-30 / R2 (Design Brief): chỉ giao cụ cho người trong danh sách được đón, đối chiếu 4 số cuối CCCD.
        // Không khớp → chặn, trừ khi nhân viên ghi lý do ngoại lệ (gia đình + quản lý được cảnh báo ngay).
        var pickupPersons = await _context.AuthorizedPickupPersons
            .Where(p => p.ElderlyId == request.ElderlyId && p.IsActive)
            .ToListAsync();
        string? pickupLabel = null;
        var unverifiedOverride = false;
        if (request.ToShuttle)
        {
            // BR-HO-01: giao cho xe đưa đón của trung tâm; gia đình xác nhận khi nhân viên trả cụ về nhà
            pickupLabel = "xe đưa đón của trung tâm";
            record.Notes = "Giao cho xe đưa đón của trung tâm.";
        }
        else if (pickupPersons.Count > 0)
        {
            var chosen = pickupPersons.FirstOrDefault(p => p.PickupPersonId == request.PickupPersonId);
            if (chosen != null && string.Equals(chosen.IdCardLast4, request.IdCardLast4?.Trim(), StringComparison.Ordinal))
            {
                record.PickupPersonId = chosen.PickupPersonId;
                pickupLabel = $"{chosen.FullName}{(chosen.Relationship == null ? "" : $" ({chosen.Relationship})")}";
            }
            else if (!string.IsNullOrWhiteSpace(request.OverrideReason))
            {
                unverifiedOverride = true;
                record.Notes = $"Đón không xác minh: {request.OverrideReason.Trim()}";
            }
            else
            {
                return FailCheckOut(400, chosen == null
                    ? "Vui lòng chọn người đón trong danh sách được ủy quyền."
                    : "4 số cuối CCCD không khớp với người được ủy quyền. Hãy gọi người liên hệ chính của gia đình.");
            }
        }
        else
        {
            record.Notes = "Gia đình chưa đăng ký người được đón.";
        }

        // Gia đình xác nhận đã về nhà (theo dịch vụ xe đưa đón SHUTTLE đã được duyệt)
        List<int> shuttleConfirmFamilyUserIds = new();
        shuttleConfirmFamilyUserIds = await GetApprovedShuttleFamilyUserIdsAsync(record.ElderlyId);
        record.IsDropoffConfirmationRequired = shuttleConfirmFamilyUserIds.Count > 0;

        // Reset mặc định
        record.DropoffConfirmStatus = null;
        record.DropoffConfirmDeadline = null;
        record.DropoffConfirmedAt = null;
        record.DropoffConfirmedBy = null;

        if (record.IsDropoffConfirmationRequired)
        {
            var deadline = record.AttendanceDate.ToDateTime(new TimeOnly(21, 0));
            record.DropoffConfirmDeadline = deadline;
            if (now >= deadline)
            {
                record.DropoffConfirmStatus = "AutoConfirmed";
                record.DropoffConfirmedAt = now;
                record.DropoffConfirmedBy = null;
            }
            else
            {
                record.DropoffConfirmStatus = "Pending";
            }
        }

        record.CheckOutAt = now;
        record.CheckOutTime = TimeOnly.FromDateTime(now);
        record.CheckedOutBy = userId;
        record.Status = "CheckedOut";

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "CHECK_OUT", nameof(AttendanceRecord), record.AttendanceId.ToString(), new
        {
            record.ElderlyId,
            record.AttendanceDate,
            record.PickupPersonId,
            UnverifiedOverride = unverifiedOverride,
            request.ToShuttle
        });

        // WF-02: báo gia đình khi cụ rời trung tâm (kèm người đón)
        var elderlyName = await _context.ElderlyMembers
            .Where(e => e.ElderlyId == record.ElderlyId)
            .Select(e => e.FullName)
            .FirstOrDefaultAsync() ?? "Người cao tuổi";
        await CareLogShared.NotifyFamilyAsync(_context, record.ElderlyId,
            $"{elderlyName} đã rời trung tâm",
            $"Điểm danh ra lúc {now:HH:mm} ngày {now:dd/MM/yyyy}."
                + (pickupLabel != null ? $" Người đón: {pickupLabel}." : string.Empty),
            "Attendance", nameof(AttendanceRecord), record.AttendanceId);

        // Gia đình có đăng ký xe đưa đón → gửi noti để xác nhận đã về nhà
        if (record.IsDropoffConfirmationRequired &&
            (record.DropoffConfirmStatus == "Pending" || record.DropoffConfirmStatus == "AutoConfirmed"))
        {
            var title = record.DropoffConfirmStatus == "Pending" ? "Xác nhận đã về nhà" : "Đã tự xác nhận đã về nhà";
            var deadlineText = record.DropoffConfirmDeadline?.ToString("HH:mm") ?? "21:00";
            var message = record.DropoffConfirmStatus == "Pending"
                ? $"{elderlyName} đã checkout lúc {now:HH:mm} ngày {now:dd/MM/yyyy}. Vui lòng xác nhận đã nhận cụ về nhà trước {deadlineText}."
                : $"{elderlyName} đã được hệ thống tự xác nhận đã về nhà do quá hạn {deadlineText}.";

            await CareLogShared.AddNotificationsAsync(
                _context,
                shuttleConfirmFamilyUserIds,
                title,
                message,
                "DropoffConfirm",
                "Attendance",
                record.AttendanceId
            );
        }

        if (unverifiedOverride)
        {
            var warn = $"{elderlyName} được giao cho người KHÔNG có trong danh sách được đón. Lý do: {request.OverrideReason!.Trim()}";
            await CareLogShared.NotifyFamilyAsync(_context, record.ElderlyId, "Cảnh báo đón cụ", warn, "PickupAlert", nameof(AttendanceRecord), record.AttendanceId);
            await CareLogShared.NotifyManagersAsync(_context, "Cảnh báo đón cụ", warn, "PickupAlert", nameof(AttendanceRecord), record.AttendanceId);
        }

        // BR-34: đón sau 19:30 → ghi sự cố đón trễ
        if (!request.ToShuttle && TimeOnly.FromDateTime(now) > new TimeOnly(19, 30))
        {
            var late = new IncidentReport
            {
                ElderlyId = record.ElderlyId,
                ReportedBy = userId,
                IncidentType = "LATE_PICKUP",
                Severity = "Low",
                Description = $"Gia đình đón trễ lúc {now:HH:mm} (sau giờ đóng cửa 19:30).",
                OccurredAt = now,
                ReportedAt = now,
                Status = "Open"
            };
            await _context.IncidentReports.AddAsync(late);
            await CareLogShared.NotifyManagersAsync(_context, $"Đón trễ: {elderlyName}", late.Description, "Incident", nameof(IncidentReport), null);
        }

        await _context.SaveChangesAsync();

        return new AttendanceActionResult<CheckOutResponseDto>
        {
            StatusCode = 200,
            Body = ApiResponse<CheckOutResponseDto>.Ok(MapCheckOut(record), "Check-out thành công.")
        };
    }

    public async Task<AttendanceActionResult<List<AttendanceListItemDto>>> GetListAsync(int userId, DateOnly? date)
    {
        var user = await _context.Users
            .AsNoTracking()
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId);

        if (user == null)
        {
            return FailList(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        }

        if (!user.IsActive)
        {
            return FailList(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        }

        var canViewAll = CanViewAllAttendance(user); // Staff + Manager (SRS 3.1.3: Manager = V)
        var familyElderlyIds = canViewAll ? null : await GetFamilyElderlyIdsAsync(userId);
        if (!canViewAll && familyElderlyIds == null) return FailList(403, "Tài khoản không có quyền xem điểm danh.");

        var targetDate = date ?? VietnamTime.Today;

        var items = await _context.AttendanceRecords
            .AsNoTracking()
            .Where(a => a.AttendanceDate == targetDate && (canViewAll || familyElderlyIds!.Contains(a.ElderlyId)))
            .OrderBy(a => a.CheckInAt)
            .Select(a => new AttendanceListItemDto
            {
                AttendanceId = a.AttendanceId,
                ElderlyId = a.ElderlyId,
                ElderlyName = a.Elderly.FullName,
                AttendanceDate = a.AttendanceDate,
                CheckInAt = a.CheckInAt,
                CheckOutAt = a.CheckOutAt,
                Status = a.Status,
                CheckedInBy = a.CheckedInBy,
                CheckedOutBy = a.CheckedOutBy,
                RegistrationId = a.RegistrationId,

                IsDropoffConfirmationRequired = a.IsDropoffConfirmationRequired,
                DropoffConfirmStatus = a.DropoffConfirmStatus,
                DropoffConfirmDeadline = a.DropoffConfirmDeadline,
                DropoffConfirmedAt = a.DropoffConfirmedAt
            })
            .ToListAsync();

        return new AttendanceActionResult<List<AttendanceListItemDto>>
        {
            StatusCode = 200,
            Body = ApiResponse<List<AttendanceListItemDto>>.Ok(items, "Lấy danh sách điểm danh thành công.")
        };
    }

    public async Task<AttendanceActionResult<AttendanceDetailDto>> GetByIdAsync(int userId, int attendanceId)
    {
        if (attendanceId <= 0)
        {
            return FailDetail(400, "Mã điểm danh không hợp lệ.");
        }

        var user = await _context.Users
            .AsNoTracking()
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId);

        if (user == null)
        {
            return FailDetail(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        }

        if (!user.IsActive)
        {
            return FailDetail(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        }

        var canViewAll = CanViewAllAttendance(user); // Staff + Manager (SRS 3.1.3: Manager = V)
        if (!canViewAll && !await IsFamilyLinkedAsync(userId, await _context.AttendanceRecords.Where(a => a.AttendanceId == attendanceId).Select(a => a.ElderlyId).FirstOrDefaultAsync()))
            return FailDetail(403, "Bạn không có quyền xem bản ghi điểm danh này.");

        var detail = await _context.AttendanceRecords
            .AsNoTracking()
            .Where(a => a.AttendanceId == attendanceId)
            .Select(a => new AttendanceDetailDto
            {
                AttendanceId = a.AttendanceId,
                ElderlyId = a.ElderlyId,
                ElderlyName = a.Elderly.FullName,
                RegistrationId = a.RegistrationId,
                AttendanceDate = a.AttendanceDate,
                Status = a.Status,
                CheckInAt = a.CheckInAt,
                CheckOutAt = a.CheckOutAt,
                CheckInTime = a.CheckInTime,
                CheckOutTime = a.CheckOutTime,
                CheckedInBy = a.CheckedInBy,
                CheckedOutBy = a.CheckedOutBy,
                CreatedAt = a.CreatedAt,
                UpdatedAt = a.UpdatedAt,
                UpdatedBy = a.UpdatedBy,
                CorrectionReason = a.CorrectionReason,

                IsDropoffConfirmationRequired = a.IsDropoffConfirmationRequired,
                DropoffConfirmStatus = a.DropoffConfirmStatus,
                DropoffConfirmDeadline = a.DropoffConfirmDeadline,
                DropoffConfirmedAt = a.DropoffConfirmedAt
            })
            .FirstOrDefaultAsync();

        if (detail == null)
        {
            return FailDetail(404, "Không tìm thấy bản ghi điểm danh.");
        }

        return new AttendanceActionResult<AttendanceDetailDto>
        {
            StatusCode = 200,
            Body = ApiResponse<AttendanceDetailDto>.Ok(detail, "Lấy chi tiết điểm danh thành công.")
        };
    }

    public async Task<AttendanceActionResult<AttendanceDetailDto>> CorrectAsync(int userId, int attendanceId, CorrectAttendanceRequestDto request)
    {
        if (attendanceId <= 0)
            return FailDetail(400, "Mã điểm danh không hợp lệ.");

        var user = await _context.Users
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId);

        if (user == null)
            return FailDetail(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");

        if (!user.IsActive)
            return FailDetail(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");

        if (!HasRole(user, "Staff"))
            return FailDetail(403, "Chỉ nhân viên chăm sóc mới được sửa điểm danh.");

        var record = await _context.AttendanceRecords
            .Include(a => a.Elderly)
            .FirstOrDefaultAsync(a => a.AttendanceId == attendanceId);

        if (record == null)
            return FailDetail(404, "Không tìm thấy bản ghi điểm danh.");

        if (record.CheckInAt == null)
            return FailDetail(400, "Bản ghi chưa có check-in nên không thể sửa.");

        var assignError = await EnsureStaffCanAttendAsync(user, record.ElderlyId, record.AttendanceDate);
        if (assignError != null)
            return FailDetail(403, assignError);

        if (request.CheckInAt == null)
            return FailDetail(400, "Vui lòng nhập giờ check-in.");

        var newCheckIn = NormalizeToUnspecified(request.CheckInAt.Value);
        if (DateOnly.FromDateTime(newCheckIn) != record.AttendanceDate)
            return FailDetail(400, "Giờ check-in phải nằm trong ngày điểm danh.");

        DateTime? newCheckOut = null;
        if (request.ClearCheckOut)
        {
            newCheckOut = null;
        }
        else if (request.CheckOutAt.HasValue)
        {
            newCheckOut = NormalizeToUnspecified(request.CheckOutAt.Value);
            if (DateOnly.FromDateTime(newCheckOut.Value) != record.AttendanceDate)
                return FailDetail(400, "Giờ check-out phải nằm trong ngày điểm danh.");
            if (newCheckOut.Value < newCheckIn)
                return FailDetail(400, "Giờ check-out phải sau hoặc bằng giờ check-in.");
        }
        else if (record.CheckOutAt != null)
        {
            return FailDetail(400, "Vui lòng nhập giờ check-out hoặc chọn hủy check-out.");
        }

        var oldIn = record.CheckInAt;
        var oldOut = record.CheckOutAt;

        var now = VietnamTime.Now;
        // Dùng lại cho phần gửi noti "xác nhận đã về nhà" sau khi lưu.
        List<int> shuttleConfirmFamilyUserIds = new();

        record.CheckInAt = newCheckIn;
        record.CheckInTime = TimeOnly.FromDateTime(newCheckIn);
        record.CheckOutAt = newCheckOut;
        record.CheckOutTime = newCheckOut.HasValue ? TimeOnly.FromDateTime(newCheckOut.Value) : null;
        record.Status = newCheckOut.HasValue ? "CheckedOut" : "Present";
        if (newCheckOut == null)
        {
            record.CheckedOutBy = null;
            record.IsDropoffConfirmationRequired = false;
            record.DropoffConfirmStatus = null;
            record.DropoffConfirmDeadline = null;
            record.DropoffConfirmedAt = null;
            record.DropoffConfirmedBy = null;
        }
        else
        {
            record.CheckedOutBy = userId;

            // Reset lại luồng xác nhận về nhà theo dữ liệu SHUTTLE approved (nếu có).
            record.IsDropoffConfirmationRequired = false;
            record.DropoffConfirmStatus = null;
            record.DropoffConfirmDeadline = null;
            record.DropoffConfirmedAt = null;
            record.DropoffConfirmedBy = null;

            shuttleConfirmFamilyUserIds = await GetApprovedShuttleFamilyUserIdsAsync(record.ElderlyId);
            record.IsDropoffConfirmationRequired = shuttleConfirmFamilyUserIds.Count > 0;

            if (record.IsDropoffConfirmationRequired)
            {
                var deadline = record.AttendanceDate.ToDateTime(new TimeOnly(21, 0));
                record.DropoffConfirmDeadline = deadline;

                if (now >= deadline)
                {
                    record.DropoffConfirmStatus = "AutoConfirmed";
                    record.DropoffConfirmedAt = now;
                    record.DropoffConfirmedBy = null;
                }
                else
                {
                    record.DropoffConfirmStatus = "Pending";
                }
            }
        }
        record.CorrectionReason = null;
        record.UpdatedAt = now;
        record.UpdatedBy = userId;

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "CORRECT_ATTENDANCE", nameof(AttendanceRecord), record.AttendanceId.ToString(), new
        {
            record.ElderlyId,
            OldCheckInAt = oldIn,
            OldCheckOutAt = oldOut,
            NewCheckInAt = record.CheckInAt,
            NewCheckOutAt = record.CheckOutAt,
            ClearCheckOut = request.ClearCheckOut
        });

        var name = record.Elderly?.FullName ?? "Người cao tuổi";
        var summary = $"Điểm danh đã được cập nhật: đến {record.CheckInAt:HH:mm}"
            + (record.CheckOutAt != null
                ? $", về {record.CheckOutAt:HH:mm}."
                : request.ClearCheckOut
                    ? ". Check-out đã được hủy (đang có mặt tại trung tâm)."
                    : ".");
        await CareLogShared.NotifyFamilyAsync(_context, record.ElderlyId,
            $"Cập nhật điểm danh · {name}", summary,
            "Attendance", nameof(AttendanceRecord), record.AttendanceId);

        // Nếu checkout theo SHUTTLE → gửi noti để gia đình xác nhận về nhà lại (do staff đã sửa điểm danh).
        if (record.IsDropoffConfirmationRequired &&
            (record.DropoffConfirmStatus == "Pending" || record.DropoffConfirmStatus == "AutoConfirmed"))
        {
            var title = record.DropoffConfirmStatus == "Pending" ? "Xác nhận đã về nhà" : "Đã tự xác nhận đã về nhà";
            var deadlineText = record.DropoffConfirmDeadline?.ToString("HH:mm") ?? "21:00";
            var message = record.DropoffConfirmStatus == "Pending"
                ? $"{name} đã được cập nhật check-out lúc {record.CheckOutAt:HH:mm} ngày {record.CheckOutAt:dd/MM/yyyy}. Vui lòng xác nhận đã nhận cụ về nhà trước {deadlineText}."
                : $"{name} đã được hệ thống tự xác nhận đã về nhà do quá hạn {deadlineText}.";

            await CareLogShared.AddNotificationsAsync(
                _context,
                shuttleConfirmFamilyUserIds,
                title,
                message,
                "DropoffConfirm",
                "Attendance",
                record.AttendanceId
            );
        }
        await _context.SaveChangesAsync();

        return new AttendanceActionResult<AttendanceDetailDto>
        {
            StatusCode = 200,
            Body = ApiResponse<AttendanceDetailDto>.Ok(MapDetail(record), "Đã sửa điểm danh thành công.")
        };
    }

    /// <summary>
    /// Gia đình xác nhận đã về nhà (checkout) khi nhân viên check-out theo SHUTTLE approved.
    /// </summary>
    public async Task<AttendanceActionResult<AttendanceDetailDto>> ConfirmDropoffAsync(int userId, int attendanceId, ConfirmDropoffRequestDto request)
    {
        if (attendanceId <= 0)
            return FailDetail(400, "Mã điểm danh không hợp lệ.");

        var record = await _context.AttendanceRecords
            .Include(a => a.Elderly)
            .FirstOrDefaultAsync(a => a.AttendanceId == attendanceId);

        if (record == null)
            return FailDetail(404, "Không tìm thấy bản ghi điểm danh.");

        if (!record.IsDropoffConfirmationRequired)
            return FailDetail(409, "Bản ghi này không cần xác nhận đã về nhà.");

        if (!await IsUserApprovedShuttleForElderlyAsync(userId, record.ElderlyId))
            return FailDetail(403, "Bạn không có quyền xác nhận cho lượt này.");

        if (record.DropoffConfirmStatus is null)
            return FailDetail(409, "Lượt xác nhận này chưa sẵn sàng.");

        var now = VietnamTime.Now;
        var deadline = record.DropoffConfirmDeadline ?? record.AttendanceDate.ToDateTime(new TimeOnly(21, 0));

        // BR-HO-03 style: quá hạn mà job nền chưa chạy → coi như đã AutoConfirmed ngay khi người nhà bấm xác nhận.
        if (record.DropoffConfirmStatus == "Pending" && deadline <= now)
        {
            record.DropoffConfirmStatus = "AutoConfirmed";
            record.DropoffConfirmedAt = deadline;
            record.DropoffConfirmedBy = null;
            await _context.SaveChangesAsync();

            return FailDetail(409, "Đã quá hạn, hệ thống đã tự xác nhận lượt này.");
        }

        if (record.DropoffConfirmStatus != "Pending")
            return FailDetail(409, record.DropoffConfirmStatus == "AutoConfirmed"
                ? "Đã quá hạn, hệ thống đã tự xác nhận lượt này."
                : "Lượt xác nhận này đã được phản hồi.");

        if (request.Agree)
        {
            record.DropoffConfirmStatus = "Confirmed";
            record.DropoffConfirmedAt = now;
            record.DropoffConfirmedBy = userId;
            await _context.SaveChangesAsync();

            await AuditLogWriter.WriteAsync(_context, userId, "CONFIRM_DROPOFF", nameof(AttendanceRecord),
                record.AttendanceId.ToString(), new { record.ElderlyId, record.AttendanceDate });

            return new AttendanceActionResult<AttendanceDetailDto>
            {
                StatusCode = 200,
                Body = ApiResponse<AttendanceDetailDto>.Ok(MapDetail(record), "Cảm ơn bạn đã xác nhận đã về nhà.")
            };
        }

        // Hiện tại flow chỉ yêu cầu confirm checkout; báo sai có thể bổ sung sau.
        return FailDetail(400, "Hiện tại chưa hỗ trợ báo sai xác nhận đã về nhà.");
    }

    /// <summary>
    /// Job nền: tự chuyển Pending → AutoConfirmed nếu quá 21:00 (giờ VN) mà gia đình chưa xác nhận.
    /// </summary>
    public async Task<int> AutoConfirmDropoffDueAsync(CancellationToken cancellationToken = default)
    {
        var now = VietnamTime.Now;
        var due = await _context.AttendanceRecords
            .Include(a => a.Elderly)
            .Where(a =>
                a.IsDropoffConfirmationRequired
                && a.DropoffConfirmStatus == "Pending"
                && a.DropoffConfirmDeadline != null
                && a.DropoffConfirmDeadline <= now)
            .ToListAsync(cancellationToken);

        if (due.Count == 0) return 0;

        foreach (var record in due)
        {
            record.DropoffConfirmStatus = "AutoConfirmed";
            record.DropoffConfirmedAt = record.DropoffConfirmDeadline;
            record.DropoffConfirmedBy = null;

            // Gửi noti cho đúng các gia đình có đăng ký SHUTTLE approved cho người này.
            var shuttleFamilyUserIds = await GetApprovedShuttleFamilyUserIdsAsync(record.ElderlyId);
            if (shuttleFamilyUserIds.Count > 0)
            {
                var deadlineText = record.DropoffConfirmDeadline?.ToString("HH:mm") ?? "21:00";
                var elderlyName = record.Elderly?.FullName ?? "Người cao tuổi";
                var message = $"{elderlyName} đã được hệ thống tự xác nhận đã về nhà do quá hạn {deadlineText}.";

                await CareLogShared.AddNotificationsAsync(
                    _context,
                    shuttleFamilyUserIds,
                    "Đã tự xác nhận đã về nhà",
                    message,
                    "DropoffConfirm",
                    "Attendance",
                    record.AttendanceId
                );
            }
        }

        await _context.SaveChangesAsync(cancellationToken);
        return due.Count;
    }

    public async Task<AttendanceActionResult<List<AttendanceListItemDto>>> GetHistoryByElderlyAsync(int userId, int elderlyId)
    {
        if (elderlyId <= 0)
        {
            return FailList(400, "Mã người cao tuổi không hợp lệ.");
        }

        var user = await _context.Users
            .AsNoTracking()
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId);

        if (user == null)
        {
            return FailList(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        }

        if (!user.IsActive)
        {
            return FailList(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        }

        var canViewAll = CanViewAllAttendance(user); // Staff + Manager (SRS 3.1.3: Manager = V)
        if (!canViewAll && !await IsFamilyLinkedAsync(userId, elderlyId))
            return FailList(403, "Bạn không có quyền xem lịch sử người cao tuổi này.");

        var elderlyExists = await _context.ElderlyMembers
            .AsNoTracking()
            .AnyAsync(e => e.ElderlyId == elderlyId);

        if (!elderlyExists)
        {
            return FailList(404, "Không tìm thấy người cao tuổi.");
        }

        var items = await _context.AttendanceRecords
            .AsNoTracking()
            .Where(a => a.ElderlyId == elderlyId)
            .OrderByDescending(a => a.AttendanceDate)
            .ThenByDescending(a => a.CheckInAt)
            .Select(a => new AttendanceListItemDto
            {
                AttendanceId = a.AttendanceId,
                ElderlyId = a.ElderlyId,
                ElderlyName = a.Elderly.FullName,
                AttendanceDate = a.AttendanceDate,
                CheckInAt = a.CheckInAt,
                CheckOutAt = a.CheckOutAt,
                Status = a.Status,
                CheckedInBy = a.CheckedInBy,
                CheckedOutBy = a.CheckedOutBy,
                RegistrationId = a.RegistrationId,

                IsDropoffConfirmationRequired = a.IsDropoffConfirmationRequired,
                DropoffConfirmStatus = a.DropoffConfirmStatus,
                DropoffConfirmDeadline = a.DropoffConfirmDeadline,
                DropoffConfirmedAt = a.DropoffConfirmedAt
            })
            .ToListAsync();

        return new AttendanceActionResult<List<AttendanceListItemDto>>
        {
            StatusCode = 200,
            Body = ApiResponse<List<AttendanceListItemDto>>.Ok(items, "Lấy lịch sử điểm danh thành công.")
        };
    }

    public async Task<AttendanceActionResult<List<AttendanceListItemDto>>> GetPresentTodayAsync(int userId)
    {
        var user = await _context.Users
            .AsNoTracking()
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId);

        if (user == null)
        {
            return FailList(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        }

        if (!user.IsActive)
        {
            return FailList(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        }

        var canViewAll = CanViewAllAttendance(user); // Staff + Manager (SRS 3.1.3: Manager = V)
        var familyElderlyIds = canViewAll ? null : await GetFamilyElderlyIdsAsync(userId);
        if (!canViewAll && familyElderlyIds == null) return FailList(403, "Tài khoản không có quyền xem điểm danh.");

        var today = VietnamTime.Today;

        var items = await _context.AttendanceRecords
            .AsNoTracking()
            .Where(a => a.AttendanceDate == today
                     && a.CheckInAt != null
                     && a.CheckOutAt == null
                     && (canViewAll || familyElderlyIds!.Contains(a.ElderlyId)))
            .OrderBy(a => a.CheckInAt)
            .Select(a => new AttendanceListItemDto
            {
                AttendanceId = a.AttendanceId,
                ElderlyId = a.ElderlyId,
                ElderlyName = a.Elderly.FullName,
                AttendanceDate = a.AttendanceDate,
                CheckInAt = a.CheckInAt,
                CheckOutAt = a.CheckOutAt,
                Status = a.Status,
                CheckedInBy = a.CheckedInBy,
                CheckedOutBy = a.CheckedOutBy,
                RegistrationId = a.RegistrationId,

                IsDropoffConfirmationRequired = a.IsDropoffConfirmationRequired,
                DropoffConfirmStatus = a.DropoffConfirmStatus,
                DropoffConfirmDeadline = a.DropoffConfirmDeadline,
                DropoffConfirmedAt = a.DropoffConfirmedAt
            })
            .ToListAsync();

        return new AttendanceActionResult<List<AttendanceListItemDto>>
        {
            StatusCode = 200,
            Body = ApiResponse<List<AttendanceListItemDto>>.Ok(items, "Lấy danh sách người cao tuổi đang có mặt hôm nay thành công.")
        };
    }

    private async Task<ServiceRegistration?> FindValidRegistrationForDateAsync(int elderlyId, DateOnly date)
    {
        var candidates = await _context.ServiceRegistrations
            .AsNoTracking()
            .Where(r => r.ElderlyId == elderlyId
                     && r.Status == "Confirmed"
                     && r.StartDate <= date
                     && (r.EndDate == null || r.EndDate >= date))
            .OrderByDescending(r => r.StartDate)
            .ThenByDescending(r => r.RegistrationId)
            .ToListAsync();

        return candidates.FirstOrDefault(r => IsServiceDay(r, date));
    }

    private static bool IsServiceDay(ServiceRegistration registration, DateOnly date)
    {
        if (registration.RegistrationType.Equals("daily", StringComparison.OrdinalIgnoreCase))
        {
            if (string.IsNullOrWhiteSpace(registration.SelectedDatesJson)) return false;
            try
            {
                var dates = JsonSerializer.Deserialize<List<string>>(registration.SelectedDatesJson);
                return dates?.Contains(date.ToString("yyyy-MM-dd")) == true;
            }
            catch
            {
                return false;
            }
        }

        var dayOfWeek = date.DayOfWeek;
        return registration.MonthlyPattern?.ToLowerInvariant() switch
        {
            "mwf" or "mon_wed_fri" => dayOfWeek is DayOfWeek.Monday or DayOfWeek.Wednesday or DayOfWeek.Friday,
            "tts" or "tue_thu_sat" => dayOfWeek is DayOfWeek.Tuesday or DayOfWeek.Thursday or DayOfWeek.Saturday,
            _ => dayOfWeek != DayOfWeek.Sunday
        };
    }

    private static bool HasRole(User user, params string[] roleNames) =>
        user.Roles?.Any(r => roleNames.Contains(r.RoleName)) == true;

    /// <summary>
    /// Chỉ staff được phân lịch hôm đó và phụ trách nhóm chứa cụ mới được check-in/out/sửa.
    /// </summary>
    private async Task<string?> EnsureStaffCanAttendAsync(User staff, int elderlyId, DateOnly date)
    {
        if (HasRole(staff, "Admin"))
            return null;

        var schedule = await _context.StaffSchedules
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.StaffId == staff.UserId && s.WorkDate == date);

        if (schedule != null)
        {
            var off = !schedule.IsWorking
                || string.Equals(schedule.Availability, "Off", StringComparison.OrdinalIgnoreCase)
                || string.Equals(schedule.Availability, "Leave", StringComparison.OrdinalIgnoreCase);
            if (off)
                return NotScheduledMessage;
        }

        if (!await IsStaffAssignedToElderlyAsync(staff.UserId, elderlyId, date))
            return NotAssignedMessage;

        return null;
    }

    private async Task<bool> IsStaffAssignedToElderlyAsync(int staffUserId, int elderlyId, DateOnly date)
    {
        var planIds = await _context.DailySchedulePlans
            .AsNoTracking()
            .Where(p => p.PlanDate == date && (p.Status == "Published" || p.Status == "Confirmed"))
            .Select(p => p.PlanId)
            .ToListAsync();

        if (planIds.Count == 0)
            return false;

        var viaGroup = await _context.CareGroupMembers
            .AsNoTracking()
            .AnyAsync(m => planIds.Contains(m.Group.PlanId)
                        && m.Group.StaffId == staffUserId
                        && m.ElderlyId == elderlyId);

        if (viaGroup)
            return true;

        return await _context.StaffCareAssignments
            .AsNoTracking()
            .AnyAsync(a => planIds.Contains(a.PlanId)
                        && a.StaffId == staffUserId
                        && a.ElderlyId == elderlyId);
    }

    /// <summary>
    /// Staff, Manager (role Center/CenterManager) và Admin xem được điểm danh của mọi cụ
    /// (Admin dùng chung dashboard Center như các API /api/center khác). Chỉ Staff được check-in/out.
    /// </summary>
    private static bool CanViewAllAttendance(User user) => HasRole(user, "Staff", "Center", "CenterManager", "Admin");

    private Task<bool> IsFamilyLinkedAsync(int userId, int elderlyId) =>
        _context.ElderlyFamilyRelationships.AnyAsync(r =>
            r.FamilyMember.UserId == userId && r.ElderlyId == elderlyId);

    private async Task<List<int>> GetApprovedShuttleFamilyUserIdsAsync(int elderlyId)
    {
        // Chỉ lấy các gia đình đã đăng ký SHUTTLE (Approved) và đang được cho phép nhận noti cho người cao tuổi.
        return await _context.AddServiceRegistrations
            .AsNoTracking()
            .Where(r =>
                r.ElderlyId == elderlyId
                && r.Status == "Approved"
                && r.AddService.Code == "SHUTTLE"
                && _context.ElderlyFamilyRelationships.Any(rel =>
                    rel.ElderlyId == elderlyId
                    && rel.FamilyMember.UserId == r.FamilyUserId))
            .Select(r => r.FamilyUserId)
            .Distinct()
            .ToListAsync();
    }

    private Task<bool> IsUserApprovedShuttleForElderlyAsync(int userId, int elderlyId) =>
        _context.AddServiceRegistrations.AsNoTracking().AnyAsync(r =>
            r.ElderlyId == elderlyId
            && r.FamilyUserId == userId
            && r.Status == "Approved"
            && r.AddService.Code == "SHUTTLE"
            && _context.ElderlyFamilyRelationships.Any(rel =>
                rel.ElderlyId == elderlyId
                && rel.FamilyMember.UserId == userId));

    private async Task<List<int>?> GetFamilyElderlyIdsAsync(int userId)
    {
        var familyMemberId = await _context.FamilyMembers
            .Where(f => f.UserId == userId)
            .Select(f => (int?)f.FamilyMemberId)
            .FirstOrDefaultAsync();

        if (!familyMemberId.HasValue) return null;

        return await _context.ElderlyFamilyRelationships
            .Where(r => r.FamilyMemberId == familyMemberId.Value)
            .Select(r => r.ElderlyId)
            .ToListAsync();
    }

    private static AttendanceActionResult<CheckInResponseDto> FailCheckIn(int statusCode, string message) => new()
    {
        StatusCode = statusCode,
        Body = ApiResponse<CheckInResponseDto>.Fail(message)
    };

    private static AttendanceActionResult<CheckInResponseDto> ConflictCheckIn() => new()
    {
        StatusCode = 409,
        Body = ApiResponse<CheckInResponseDto>.Fail(DuplicateMessage)
    };

    private static AttendanceActionResult<CheckOutResponseDto> FailCheckOut(int statusCode, string message) => new()
    {
        StatusCode = statusCode,
        Body = ApiResponse<CheckOutResponseDto>.Fail(message)
    };

    private static AttendanceActionResult<List<AttendanceListItemDto>> FailList(int statusCode, string message) => new()
    {
        StatusCode = statusCode,
        Body = ApiResponse<List<AttendanceListItemDto>>.Fail(message)
    };

    private static AttendanceActionResult<AttendanceDetailDto> FailDetail(int statusCode, string message) => new()
    {
        StatusCode = statusCode,
        Body = ApiResponse<AttendanceDetailDto>.Fail(message)
    };

    private static CheckInResponseDto MapCheckIn(AttendanceRecord record) => new()
    {
        AttendanceId = record.AttendanceId,
        ElderlyId = record.ElderlyId,
        AttendanceDate = record.AttendanceDate,
        CheckInAt = record.CheckInAt ?? default,
        Status = record.Status
    };

    private static CheckOutResponseDto MapCheckOut(AttendanceRecord record) => new()
    {
        AttendanceId = record.AttendanceId,
        ElderlyId = record.ElderlyId,
        AttendanceDate = record.AttendanceDate,
        CheckInAt = record.CheckInAt ?? default,
        CheckOutAt = record.CheckOutAt ?? default,
        Status = record.Status
    };

    private static AttendanceDetailDto MapDetail(AttendanceRecord record) => new()
    {
        AttendanceId = record.AttendanceId,
        ElderlyId = record.ElderlyId,
        ElderlyName = record.Elderly?.FullName ?? string.Empty,
        RegistrationId = record.RegistrationId,
        AttendanceDate = record.AttendanceDate,
        Status = record.Status,
        CheckInAt = record.CheckInAt,
        CheckOutAt = record.CheckOutAt,
        CheckInTime = record.CheckInTime,
        CheckOutTime = record.CheckOutTime,
        CheckedInBy = record.CheckedInBy,
        CheckedOutBy = record.CheckedOutBy,
        CreatedAt = record.CreatedAt,
        UpdatedAt = record.UpdatedAt,
        UpdatedBy = record.UpdatedBy,
        CorrectionReason = record.CorrectionReason,

        IsDropoffConfirmationRequired = record.IsDropoffConfirmationRequired,
        DropoffConfirmStatus = record.DropoffConfirmStatus,
        DropoffConfirmDeadline = record.DropoffConfirmDeadline,
        DropoffConfirmedAt = record.DropoffConfirmedAt
    };

    private static DateTime NormalizeToUnspecified(DateTime value)
    {
        if (value.Kind == DateTimeKind.Utc)
            return DateTime.SpecifyKind(value.AddHours(7), DateTimeKind.Unspecified);
        return DateTime.SpecifyKind(value, DateTimeKind.Unspecified);
    }

    private static bool IsDuplicateAttendance(DbUpdateException ex)
    {
        for (Exception? e = ex; e != null; e = e.InnerException)
        {
            var number = e.GetType().GetProperty("Number")?.GetValue(e);
            if (number is int n && (n == 2601 || n == 2627))
            {
                return true;
            }

            if (e.Message.Contains("UX_AttendanceRecords_Elderly_Date", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }

        return false;
    }
}
