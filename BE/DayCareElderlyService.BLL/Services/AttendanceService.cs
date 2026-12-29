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

    private const string PhonePickupNotesPrefix = "Xác nhận qua điện thoại:";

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
            .FirstOrDefaultAsync(a => a.ElderlyId == request.ElderlyId && a.AttendanceDate == today);

        // Đã chốt sổ → không check-in lại (dùng nút Sửa nếu cần đổi).
        if (existed != null && existed.IsCheckInConfirmed)
            return FailCheckIn(409, "Điểm danh đã xác nhận. Dùng nút Sửa để chỉnh.");

        var registration = await FindValidRegistrationForDateAsync(request.ElderlyId, today);
        if (registration == null)
            return FailCheckIn(400, NoValidRegistrationMessage);

        AttendanceRecord record;
        if (existed != null)
        {
            // Đổi draft (Check-in ↔ Vắng) trước khi chốt sổ
            record = existed;
            record.Status = "Present";
            record.CheckInAt = now;
            record.CheckInTime = TimeOnly.FromDateTime(now);
            record.CheckedInBy = userId;
            record.RegistrationId = registration.RegistrationId;
            record.IsCheckInConfirmed = false;
            record.CheckOutAt = null;
            record.CheckOutTime = null;
            record.CheckedOutBy = null;
            record.PickupPersonId = null;
            record.IsCheckOutConfirmed = false;
            record.IsDropoffConfirmationRequired = false;
            record.DropoffConfirmStatus = null;
            record.DropoffConfirmDeadline = null;
            record.DropoffConfirmedAt = null;
            record.DropoffConfirmedBy = null;
            record.UpdatedAt = now;
            record.UpdatedBy = userId;
        }
        else
        {
            record = new AttendanceRecord
            {
                ElderlyId = request.ElderlyId,
                RegistrationId = registration.RegistrationId,
                AttendanceDate = today,
                Status = "Present",
                CheckInAt = now,
                CheckInTime = TimeOnly.FromDateTime(now),
                CheckedInBy = userId,
                IsCheckInConfirmed = false,
                IsCheckOutConfirmed = false,
                CreatedAt = now
            };
            await _context.AttendanceRecords.AddAsync(record);
        }

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (IsDuplicateAttendance(ex))
        {
            _context.ChangeTracker.Clear();
            return ConflictCheckIn();
        }

        await AuditLogWriter.WriteAsync(_context, userId, "CHECK_IN_DRAFT", nameof(AttendanceRecord), record.AttendanceId.ToString(), new
        {
            record.ElderlyId,
            record.RegistrationId,
            record.AttendanceDate
        });
        await _context.SaveChangesAsync();

        return new AttendanceActionResult<CheckInResponseDto>
        {
            StatusCode = 200,
            Body = ApiResponse<CheckInResponseDto>.Ok(MapCheckIn(record), "Đã ghi nhận check-in (chưa gửi thông báo). Nhấn \"Xác nhận điểm danh\" khi hoàn tất.")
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

        if (record == null)
            return FailCheckOut(400, "Người cao tuổi chưa được điểm danh trong ngày hôm nay. Không thể check-out.");

        if (!record.IsCheckInConfirmed)
            return FailCheckOut(400, "Chưa xác nhận điểm danh. Hãy nhấn \"Xác nhận điểm danh\" trước khi check-out.");

        if (record.CheckOutAt != null)
            return FailCheckOut(409, "Người cao tuổi đã được check-out trong ngày hôm nay.");

        // Staff confirms a manual comparison; legacy clients may still submit ID digits.
        var hasPickupId = request.PickupPersonId.HasValue;
        var hasIdDigits = !string.IsNullOrEmpty(request.IdCardLast4);
        if ((!hasPickupId && (hasIdDigits || request.ConfirmedPickupInPerson)) ||
            (hasPickupId && !hasIdDigits && !request.ConfirmedPickupInPerson))
            return FailCheckOut(400, "Vui lòng chọn người đón và xác nhận đã đối chiếu thông tin thực tế.");

        if ((request.ToShuttle || request.ConfirmedByPhone) && hasPickupId)
            return FailCheckOut(400, "Chỉ được chọn một cách xác nhận bàn giao.");

        var hasPhoneDetails = !string.IsNullOrWhiteSpace(request.PhoneConfirmedPickupName)
            || !string.IsNullOrWhiteSpace(request.PhoneConfirmedContactPhone);
        if (!request.ConfirmedByPhone && hasPhoneDetails)
            return FailCheckOut(400, "Cần xác nhận đã gọi điện cho gia đình.");

        string? phonePickupNote = null;
        if (request.ConfirmedByPhone)
        {
            if (request.ToShuttle || record.Status == "Absent" || record.CheckInAt == null)
                return FailCheckOut(400, "Không thể xác nhận người đón qua điện thoại cho lượt checkout này.");

            var pickupName = request.PhoneConfirmedPickupName?.Trim();
            if (string.IsNullOrWhiteSpace(pickupName) || pickupName.Length > 150)
                return FailCheckOut(400, "Vui lòng nhập họ tên người thực tế đến đón.");

            var contact = await _context.ElderlyMembers.AsNoTracking()
                .Where(e => e.ElderlyId == request.ElderlyId)
                .Select(e => new { e.EmergencyContactName, e.EmergencyContactPhone })
                .FirstOrDefaultAsync();
            var savedPhone = contact?.EmergencyContactPhone?.Trim();
            if (string.IsNullOrWhiteSpace(savedPhone))
                return FailCheckOut(400, "Hồ sơ chưa có số liên hệ gia đình. Chưa được bàn giao.");
            if (!string.Equals(savedPhone, request.PhoneConfirmedContactPhone?.Trim(), StringComparison.Ordinal))
                return FailCheckOut(400, "Số liên hệ đã thay đổi. Tải lại thông tin và gọi xác nhận theo số trong hồ sơ.");

            var contactName = string.IsNullOrWhiteSpace(contact?.EmergencyContactName)
                ? "Liên hệ gia đình" : contact.EmergencyContactName.Trim();
            phonePickupNote = $"{PhonePickupNotesPrefix} {contactName} ({savedPhone}), lúc {now:HH:mm dd/MM/yyyy}, đồng ý cho {pickupName} đón.";
        }

        AuthorizedPickupPerson? pickupPerson = null;
        if (request.PickupPersonId.HasValue)
        {
            if (record.Status == "Absent" || record.CheckInAt == null)
                return FailCheckOut(400, "Người cao tuổi chưa được ghi nhận có mặt. Không thể giao cho người đón hộ.");
            if (hasIdDigits && !System.Text.RegularExpressions.Regex.IsMatch(request.IdCardLast4!, @"^\d{4}$"))
                return FailCheckOut(400, "Vui lòng nhập đúng 4 số cuối CCCD.");

            pickupPerson = await _context.AuthorizedPickupPersons.AsNoTracking()
                .FirstOrDefaultAsync(p => p.PickupPersonId == request.PickupPersonId.Value
                    && p.ElderlyId == request.ElderlyId && p.IsActive);
            if (pickupPerson == null)
                return FailCheckOut(400, "Người đón không còn trong danh sách được phép đón của cụ.");
            if (request.ConfirmedPickupInPerson && !System.Text.RegularExpressions.Regex.IsMatch(pickupPerson.IdCardLast4, @"^[0-9]{4}$"))
                return FailCheckOut(400, "Hồ sơ người đón thiếu 4 số cuối CCCD hợp lệ. Hãy liên hệ gia đình.");
            if (hasIdDigits && !string.Equals(pickupPerson.IdCardLast4, request.IdCardLast4, StringComparison.Ordinal))
                return FailCheckOut(400, "4 số cuối CCCD không khớp. Chưa được bàn giao.");
        }

        // Vắng vẫn cho checkout (tới muộn / về sau): nếu chưa có giờ vào thì lấy giờ checkout.
        if (record.CheckInAt == null)
        {
            record.CheckInAt = now;
            record.CheckInTime = TimeOnly.FromDateTime(now);
        }
        else if (now < record.CheckInAt.Value)
        {
            return FailCheckOut(400, "Thời gian check-out không hợp lệ (phải sau hoặc bằng thời gian check-in).");
        }

        var hasShuttle = await HasApprovedShuttleAsync(record.ElderlyId);
        // Staff: NCT có SHUTTLE → nút "Đã lên xe" (ToShuttle=true). Không SHUTTLE → checkout thường.
        if (hasShuttle && !request.ToShuttle && pickupPerson == null && phonePickupNote == null)
            return FailCheckOut(400, "Người cao tuổi dùng xe đưa đón: hãy bấm \"Đã lên xe\".");
        if (!hasShuttle && request.ToShuttle)
            return FailCheckOut(400, "Người cao tuổi chưa có đăng ký xe đưa đón (SHUTTLE) đã duyệt.");

        record.PickupPersonId = pickupPerson?.PickupPersonId;

        if (request.ToShuttle)
        {
            var deadline = record.AttendanceDate.ToDateTime(new TimeOnly(21, 0));
            record.Notes = "Staff ghi nhận đã lên xe đưa đón.";
            record.IsDropoffConfirmationRequired = true;
            record.DropoffConfirmDeadline = deadline;
            record.DropoffConfirmStatus = "Pending";
            record.DropoffConfirmedAt = null;
            record.DropoffConfirmedBy = null;
        }
        else
        {
            record.Notes = phonePickupNote;
            record.IsDropoffConfirmationRequired = false;
            record.DropoffConfirmStatus = null;
            record.DropoffConfirmDeadline = null;
            record.DropoffConfirmedAt = null;
            record.DropoffConfirmedBy = null;
        }

        record.CheckOutAt = now;
        record.CheckOutTime = TimeOnly.FromDateTime(now);
        record.CheckedOutBy = userId;
        record.Status = "CheckedOut";
        record.IsCheckOutConfirmed = false;

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "CHECK_OUT_DRAFT", nameof(AttendanceRecord), record.AttendanceId.ToString(), new
        {
            record.ElderlyId,
            record.AttendanceDate,
            ToShuttle = request.ToShuttle,
            record.PickupPersonId,
            ConfirmedPickupInPerson = request.ConfirmedPickupInPerson,
            ConfirmedByPhone = request.ConfirmedByPhone,
            PhoneConfirmation = phonePickupNote,
            record.IsDropoffConfirmationRequired
        });
        await _context.SaveChangesAsync();

        var draftMsg = request.ToShuttle
            ? "Đã ghi nhận lên xe (chưa gửi thông báo). Nhấn \"Chốt sổ checkout\" khi hoàn tất."
            : "Đã ghi nhận check-out (chưa gửi thông báo). Nhấn \"Chốt sổ checkout\" khi hoàn tất.";

        return new AttendanceActionResult<CheckOutResponseDto>
        {
            StatusCode = 200,
            Body = ApiResponse<CheckOutResponseDto>.Ok(MapCheckOut(record), draftMsg)
        };
    }

    public async Task<AttendanceActionResult<CheckOutResponseDto>> FamilyShuttleCheckOutAsync(int userId, CheckOutRequestDto request)
    {
        var user = await _context.Users.Include(u => u.Roles).FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return FailCheckOut(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        if (!user.IsActive) return FailCheckOut(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        if (!HasRole(user, "FamilyMember"))
            return FailCheckOut(403, "Chỉ tài khoản gia đình mới checkout xe đưa đón.");

        if (!await IsFamilyLinkedAsync(userId, request.ElderlyId))
            return FailCheckOut(403, "Bạn không có quyền checkout người cao tuổi này.");

        if (!await HasApprovedShuttleAsync(request.ElderlyId))
            return FailCheckOut(400, "Người cao tuổi chưa có đăng ký xe đưa đón (SHUTTLE) đã duyệt.");

        if (!await IsUserApprovedShuttleForElderlyAsync(userId, request.ElderlyId))
            return FailCheckOut(403, "Chỉ tài khoản đã đăng ký dịch vụ xe đưa đón mới được checkout.");

        var today = VietnamTime.Today;
        var now = VietnamTime.Now;
        var record = await _context.AttendanceRecords
            .Include(a => a.Elderly)
            .FirstOrDefaultAsync(a => a.ElderlyId == request.ElderlyId && a.AttendanceDate == today);

        if (record == null || !record.IsCheckInConfirmed || record.Status == "Absent")
            return FailCheckOut(400, "Người cao tuổi chưa được điểm danh có mặt hôm nay.");

        if (record.CheckOutAt != null)
            return FailCheckOut(409, "Đã checkout rồi.");

        if (record.CheckInAt == null)
        {
            record.CheckInAt = now;
            record.CheckInTime = TimeOnly.FromDateTime(now);
        }

        var deadline = record.AttendanceDate.ToDateTime(new TimeOnly(21, 0));
        record.Notes = "Gia đình checkout khi nhận cụ về nhà (xe đưa đón).";
        record.IsDropoffConfirmationRequired = true;
        record.DropoffConfirmDeadline = deadline;
        record.DropoffConfirmStatus = "Confirmed";
        record.DropoffConfirmedAt = now;
        record.DropoffConfirmedBy = userId;
        record.CheckOutAt = now;
        record.CheckOutTime = TimeOnly.FromDateTime(now);
        record.CheckedOutBy = userId;
        record.Status = "CheckedOut";
        record.IsCheckOutConfirmed = true; // gia đình tự checkout = đã chốt luôn
        record.UpdatedAt = now;
        record.UpdatedBy = userId;

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "FAMILY_SHUTTLE_CHECK_OUT", nameof(AttendanceRecord),
            record.AttendanceId.ToString(), new { record.ElderlyId, record.AttendanceDate });

        var name = record.Elderly?.FullName ?? "Người cao tuổi";
        await CareLogShared.NotifyManagersAsync(_context,
            $"Gia đình đã checkout · {name}",
            $"{name} đã được gia đình checkout (xe đưa đón) lúc {now:HH:mm} ngày {now:dd/MM/yyyy}.",
            "Attendance", nameof(AttendanceRecord), record.AttendanceId);
        await _context.SaveChangesAsync();

        return new AttendanceActionResult<CheckOutResponseDto>
        {
            StatusCode = 200,
            Body = ApiResponse<CheckOutResponseDto>.Ok(MapCheckOut(record), "Đã checkout — cảm ơn bạn đã xác nhận cụ về nhà.")
        };
    }

    public async Task<AttendanceActionResult<CheckInResponseDto>> MarkAbsentAsync(int userId, MarkAbsentRequestDto request)
    {
        var user = await _context.Users.Include(u => u.Roles).FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return FailCheckIn(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        if (!user.IsActive) return FailCheckIn(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        if (!HasRole(user, "Staff")) return FailCheckIn(403, "Chỉ nhân viên chăm sóc mới được điểm danh.");

        var elderly = await _context.ElderlyMembers.FirstOrDefaultAsync(e => e.ElderlyId == request.ElderlyId);
        if (elderly == null) return FailCheckIn(400, "Không tìm thấy người cao tuổi.");
        if (!elderly.IsActive) return FailCheckIn(400, "Hồ sơ người cao tuổi không còn hoạt động.");

        var today = VietnamTime.Today;
        var now = VietnamTime.Now;
        var assignError = await EnsureStaffCanAttendAsync(user, request.ElderlyId, today);
        if (assignError != null) return FailCheckIn(403, assignError);

        var registration = await FindValidRegistrationForDateAsync(request.ElderlyId, today);
        if (registration == null) return FailCheckIn(400, NoValidRegistrationMessage);

        var record = await _context.AttendanceRecords
            .FirstOrDefaultAsync(a => a.ElderlyId == request.ElderlyId && a.AttendanceDate == today);

        if (record != null && record.IsCheckInConfirmed)
            return FailCheckIn(409, "Điểm danh đã xác nhận. Dùng nút Sửa để đổi trạng thái.");

        if (record == null)
        {
            record = new AttendanceRecord
            {
                ElderlyId = request.ElderlyId,
                RegistrationId = registration.RegistrationId,
                AttendanceDate = today,
                Status = "Absent",
                CheckInAt = null,
                CheckInTime = null,
                CheckedInBy = userId,
                IsCheckInConfirmed = false,
                IsCheckOutConfirmed = false,
                CreatedAt = now
            };
            await _context.AttendanceRecords.AddAsync(record);
        }
        else
        {
            record.Status = "Absent";
            record.CheckInAt = null;
            record.CheckInTime = null;
            record.CheckedInBy = userId;
            record.RegistrationId = registration.RegistrationId;
            record.IsCheckInConfirmed = false;
            record.UpdatedAt = now;
            record.UpdatedBy = userId;
        }

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "MARK_ABSENT_DRAFT", nameof(AttendanceRecord), record.AttendanceId.ToString(), new { record.ElderlyId });
        await _context.SaveChangesAsync();

        return new AttendanceActionResult<CheckInResponseDto>
        {
            StatusCode = 200,
            Body = ApiResponse<CheckInResponseDto>.Ok(MapCheckIn(record), "Đã ghi nhận vắng (chưa gửi thông báo).")
        };
    }

    public async Task<AttendanceActionResult<AttendanceDetailDto>> UndoAsync(int userId, UndoAttendanceRequestDto request)
    {
        var user = await _context.Users.Include(u => u.Roles).FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return FailDetail(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        if (!user.IsActive) return FailDetail(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        if (!HasRole(user, "Staff")) return FailDetail(403, "Chỉ nhân viên chăm sóc mới được hoàn tác điểm danh.");

        var today = VietnamTime.Today;
        var assignError = await EnsureStaffCanAttendAsync(user, request.ElderlyId, today);
        if (assignError != null) return FailDetail(403, assignError);

        var record = await _context.AttendanceRecords
            .Include(a => a.Elderly)
            .FirstOrDefaultAsync(a => a.ElderlyId == request.ElderlyId && a.AttendanceDate == today);

        if (record == null)
            return FailDetail(404, "Không có thao tác điểm danh để hoàn tác.");

        // Ưu tiên hoàn tác checkout draft
        if (record.CheckOutAt != null && !record.IsCheckOutConfirmed)
        {
            record.CheckOutAt = null;
            record.CheckOutTime = null;
            record.CheckedOutBy = null;
            record.PickupPersonId = null;
            record.Status = record.CheckInAt == null ? "Absent" : "Present";
            record.IsDropoffConfirmationRequired = false;
            record.DropoffConfirmStatus = null;
            record.DropoffConfirmDeadline = null;
            record.DropoffConfirmedAt = null;
            record.DropoffConfirmedBy = null;
            record.Notes = null;
            record.UpdatedAt = VietnamTime.Now;
            record.UpdatedBy = userId;
            await _context.SaveChangesAsync();
            await AuditLogWriter.WriteAsync(_context, userId, "UNDO_CHECK_OUT_DRAFT", nameof(AttendanceRecord), record.AttendanceId.ToString(), new { record.ElderlyId });
            await _context.SaveChangesAsync();
            return new AttendanceActionResult<AttendanceDetailDto>
            {
                StatusCode = 200,
                Body = ApiResponse<AttendanceDetailDto>.Ok(MapDetail(record), "Đã hoàn tác check-out.")
            };
        }

        if (record.IsCheckOutConfirmed)
            return FailDetail(400, "Check-out đã xác nhận. Dùng nút Sửa để chỉnh.");

        if (!record.IsCheckInConfirmed)
        {
            _context.AttendanceRecords.Remove(record);
            await _context.SaveChangesAsync();
            await AuditLogWriter.WriteAsync(_context, userId, "UNDO_CHECK_IN_DRAFT", nameof(AttendanceRecord), record.AttendanceId.ToString(), new { request.ElderlyId });
            await _context.SaveChangesAsync();
            return new AttendanceActionResult<AttendanceDetailDto>
            {
                StatusCode = 200,
                Body = ApiResponse<AttendanceDetailDto>.Ok(new AttendanceDetailDto
                {
                    ElderlyId = request.ElderlyId,
                    AttendanceDate = today,
                    Status = "Undone"
                }, "Đã hoàn tác điểm danh.")
            };
        }

        return FailDetail(400, "Điểm danh đã xác nhận. Dùng nút Sửa để chỉnh.");
    }

    public async Task<AttendanceActionResult<BatchConfirmResultDto>> ConfirmCheckInAsync(int userId)
    {
        var user = await _context.Users.Include(u => u.Roles).FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return FailBatch(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        if (!user.IsActive) return FailBatch(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        if (!HasRole(user, "Staff")) return FailBatch(403, "Chỉ nhân viên chăm sóc mới được xác nhận điểm danh.");

        var today = VietnamTime.Today;
        var now = VietnamTime.Now;
        var myElderlyIds = await GetStaffAssignedElderlyIdsAsync(user.UserId, today);
        if (myElderlyIds.Count == 0)
            return FailBatch(400, "Bạn không có người cao tuổi được phân công hôm nay.");

        // Chốt sổ: ai trong nhóm chưa có bản ghi / chưa chốt → coi như Vắng.
        var existing = await _context.AttendanceRecords
            .Include(a => a.Elderly)
            .Where(a => a.AttendanceDate == today && myElderlyIds.Contains(a.ElderlyId))
            .ToListAsync();
        var existingByElderly = existing.ToDictionary(a => a.ElderlyId);

        var confirmedIds = new List<int>();
        var autoAbsentCount = 0;
        var notifiedCount = 0;

        foreach (var elderlyId in myElderlyIds)
        {
            if (!existingByElderly.TryGetValue(elderlyId, out var record))
            {
                var registration = await FindValidRegistrationForDateAsync(elderlyId, today);
                if (registration == null)
                    continue; // không có đăng ký dịch vụ hợp lệ → bỏ qua

                var elderlyName = await _context.ElderlyMembers.AsNoTracking()
                    .Where(e => e.ElderlyId == elderlyId)
                    .Select(e => e.FullName)
                    .FirstOrDefaultAsync() ?? "Người cao tuổi";

                record = new AttendanceRecord
                {
                    ElderlyId = elderlyId,
                    RegistrationId = registration.RegistrationId,
                    AttendanceDate = today,
                    Status = "Absent",
                    CheckInAt = null,
                    CheckInTime = null,
                    CheckedInBy = userId,
                    IsCheckInConfirmed = true,
                    IsCheckOutConfirmed = false,
                    CorrectionReason = null,
                    CreatedAt = now,
                    UpdatedAt = now,
                    UpdatedBy = userId
                };
                await _context.AttendanceRecords.AddAsync(record);
                await _context.SaveChangesAsync(); // cần Id để gắn noti

                await CareLogShared.NotifyFamilyAsync(_context, elderlyId,
                    $"{elderlyName} vắng mặt",
                    $"Chốt sổ điểm danh: vắng mặt ngày {today:dd/MM/yyyy}.",
                    "Attendance", nameof(AttendanceRecord), record.AttendanceId);
                confirmedIds.Add(record.AttendanceId);
                autoAbsentCount++;
                notifiedCount++;
                continue;
            }

            if (record.IsCheckInConfirmed)
                continue; // đã chốt rồi

            // Draft có mặt / vắng → chốt
            if (record.Status != "Absent" && record.Status != "Present")
                record.Status = record.CheckInAt == null ? "Absent" : "Present";

            var baseline = ReadReopenBaseline(record.CorrectionReason);
            var finalStatus = record.Status == "Absent" ? "Absent" : "Present";
            // Lần chốt đầu (không baseline) luôn noti; sau Sửa chỉ noti khi trạng thái cuối khác lúc mở sửa.
            var shouldNotify = baseline == null
                || !string.Equals(baseline, finalStatus, StringComparison.OrdinalIgnoreCase);

            record.IsCheckInConfirmed = true;
            record.CorrectionReason = null; // xóa baseline tạm
            record.UpdatedAt = now;
            record.UpdatedBy = userId;

            if (shouldNotify)
            {
                var name = record.Elderly?.FullName ?? "Người cao tuổi";
                if (finalStatus == "Absent")
                {
                    await CareLogShared.NotifyFamilyAsync(_context, record.ElderlyId,
                        $"{name} vắng mặt",
                        $"Điểm danh: vắng mặt ngày {today:dd/MM/yyyy}.",
                        "Attendance", nameof(AttendanceRecord), record.AttendanceId);
                }
                else
                {
                    await CareLogShared.NotifyFamilyAsync(_context, record.ElderlyId,
                        $"{name} đã đến trung tâm",
                        $"Điểm danh vào lúc {record.CheckInAt:HH:mm} ngày {today:dd/MM/yyyy}.",
                        "Attendance", nameof(AttendanceRecord), record.AttendanceId);
                }

                notifiedCount++;
            }

            confirmedIds.Add(record.AttendanceId);
        }

        if (confirmedIds.Count == 0)
            return FailBatch(400, "Không còn ai cần chốt sổ điểm danh hôm nay.");

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "CONFIRM_CHECK_IN_BATCH", nameof(AttendanceRecord), today.ToString("yyyy-MM-dd"), new
        {
            Count = confirmedIds.Count,
            AutoAbsentCount = autoAbsentCount,
            NotifiedCount = notifiedCount,
            Ids = confirmedIds
        });
        await _context.SaveChangesAsync();

        var msg = notifiedCount == confirmedIds.Count
            ? (autoAbsentCount > 0
                ? $"Đã chốt sổ điểm danh {confirmedIds.Count} người (trong đó {autoAbsentCount} người chưa điểm danh → vắng) và gửi thông báo gia đình."
                : $"Đã chốt sổ điểm danh {confirmedIds.Count} người cao tuổi và gửi thông báo gia đình.")
            : $"Đã chốt sổ điểm danh {confirmedIds.Count} người; gửi thông báo cho {notifiedCount} người có đổi trạng thái.";

        return new AttendanceActionResult<BatchConfirmResultDto>
        {
            StatusCode = 200,
            Body = ApiResponse<BatchConfirmResultDto>.Ok(new BatchConfirmResultDto
            {
                ConfirmedCount = confirmedIds.Count,
                AttendanceIds = confirmedIds
            }, msg)
        };
    }

    public async Task<AttendanceActionResult<BatchConfirmResultDto>> ReopenCheckInAsync(int userId)
    {
        var user = await _context.Users.Include(u => u.Roles).FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return FailBatch(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        if (!user.IsActive) return FailBatch(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        if (!HasRole(user, "Staff")) return FailBatch(403, "Chỉ nhân viên chăm sóc mới được mở lại điểm danh.");

        var today = VietnamTime.Today;
        var now = VietnamTime.Now;
        var myElderlyIds = await GetStaffAssignedElderlyIdsAsync(user.UserId, today);
        if (myElderlyIds.Count == 0)
            return FailBatch(400, "Bạn không có người cao tuổi được phân công hôm nay.");

        // Chỉ mở lại các bản ghi đã chốt nhưng chưa checkout (còn sửa được).
        var records = await _context.AttendanceRecords
            .Where(a => a.AttendanceDate == today
                        && myElderlyIds.Contains(a.ElderlyId)
                        && a.IsCheckInConfirmed
                        && a.CheckOutAt == null)
            .ToListAsync();

        if (records.Count == 0)
            return FailBatch(400, "Không còn bản ghi nào có thể mở lại để sửa (đã checkout hoặc chưa chốt sổ).");

        var ids = new List<int>();
        foreach (var record in records)
        {
            // Nhớ trạng thái lúc mở sửa (dùng CorrectionReason tạm — không thêm cột).
            var status = record.Status == "Absent" ? "Absent" : "Present";
            record.CorrectionReason = WriteReopenBaseline(status);
            record.IsCheckInConfirmed = false;
            record.UpdatedAt = now;
            record.UpdatedBy = userId;
            ids.Add(record.AttendanceId);
        }

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "REOPEN_CHECK_IN_BATCH", nameof(AttendanceRecord), today.ToString("yyyy-MM-dd"), new
        {
            Count = ids.Count,
            Ids = ids
        });
        await _context.SaveChangesAsync();

        return new AttendanceActionResult<BatchConfirmResultDto>
        {
            StatusCode = 200,
            Body = ApiResponse<BatchConfirmResultDto>.Ok(new BatchConfirmResultDto
            {
                ConfirmedCount = ids.Count,
                AttendanceIds = ids
            }, $"Đã mở lại {ids.Count} bản ghi để sửa. Chỉnh Check-in / Vắng rồi chốt sổ lại (chỉ người đổi trạng thái mới nhận thông báo).")
        };
    }

    public async Task<AttendanceActionResult<BatchConfirmResultDto>> ConfirmCheckOutAsync(int userId)
    {
        var user = await _context.Users.Include(u => u.Roles).FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return FailBatch(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        if (!user.IsActive) return FailBatch(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        if (!HasRole(user, "Staff")) return FailBatch(403, "Chỉ nhân viên chăm sóc mới được xác nhận checkout.");

        var today = VietnamTime.Today;
        var now = VietnamTime.Now;
        var myElderlyIds = await GetStaffAssignedElderlyIdsAsync(user.UserId, today);

        var drafts = await _context.AttendanceRecords
            .Include(a => a.Elderly)
            .Where(a => a.AttendanceDate == today
                        && a.CheckOutAt != null
                        && !a.IsCheckOutConfirmed
                        && myElderlyIds.Contains(a.ElderlyId))
            .ToListAsync();

        if (drafts.Count == 0)
            return FailBatch(400, "Không có bản ghi check-out nào chờ xác nhận.");

        var notifiedCount = 0;
        foreach (var record in drafts)
        {
            var isShuttle = record.IsDropoffConfirmationRequired;
            var finalKey = isShuttle ? "CheckedOut:Shuttle" : "CheckedOut:Normal";
            var baseline = ReadReopenBaseline(record.CorrectionReason);
            var shouldNotify = baseline == null
                || !string.Equals(baseline, finalKey, StringComparison.OrdinalIgnoreCase);

            record.IsCheckOutConfirmed = true;
            record.CorrectionReason = null;
            record.UpdatedAt = now;
            record.UpdatedBy = userId;

            if (shouldNotify)
            {
                var name = record.Elderly?.FullName ?? "Người cao tuổi";
                await CareLogShared.NotifyFamilyAsync(_context, record.ElderlyId,
                    isShuttle ? $"{name} đã lên xe đưa đón" : $"{name} đã rời trung tâm",
                    isShuttle
                        ? $"Đã lên xe đưa đón lúc {record.CheckOutAt:HH:mm} ngày {today:dd/MM/yyyy}."
                        : $"Điểm danh ra lúc {record.CheckOutAt:HH:mm} ngày {today:dd/MM/yyyy}.",
                    "Attendance", nameof(AttendanceRecord), record.AttendanceId);

                if (record.IsDropoffConfirmationRequired &&
                    (record.DropoffConfirmStatus == "Pending" || record.DropoffConfirmStatus == "AutoConfirmed"))
                {
                    var shuttleFamilyUserIds = await GetApprovedShuttleFamilyUserIdsAsync(record.ElderlyId);
                    var deadlineText = record.DropoffConfirmDeadline?.ToString("HH:mm") ?? "21:00";
                    var title = record.DropoffConfirmStatus == "Pending" ? "Xác nhận đã về nhà" : "Đã tự xác nhận đã về nhà";
                    var message = record.DropoffConfirmStatus == "Pending"
                        ? $"{name} đã lên xe đưa đón lúc {record.CheckOutAt:HH:mm} ngày {today:dd/MM/yyyy}. Vui lòng mở trang điểm danh và bấm xác nhận đã về nhà trước {deadlineText}."
                        : $"{name} đã được hệ thống tự xác nhận đã về nhà do quá hạn {deadlineText}.";

                    await CareLogShared.AddNotificationsAsync(
                        _context, shuttleFamilyUserIds, title, message,
                        "DropoffConfirm", "Attendance", record.AttendanceId);
                }

                notifiedCount++;
            }
        }

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "CONFIRM_CHECK_OUT_BATCH", nameof(AttendanceRecord), today.ToString("yyyy-MM-dd"), new
        {
            Count = drafts.Count,
            NotifiedCount = notifiedCount,
            Ids = drafts.Select(d => d.AttendanceId).ToList()
        });
        await _context.SaveChangesAsync();

        var outMsg = notifiedCount == drafts.Count
            ? $"Đã chốt sổ checkout {drafts.Count} người và gửi thông báo gia đình."
            : $"Đã chốt sổ checkout {drafts.Count} người; gửi thông báo cho {notifiedCount} người có đổi trạng thái.";

        return new AttendanceActionResult<BatchConfirmResultDto>
        {
            StatusCode = 200,
            Body = ApiResponse<BatchConfirmResultDto>.Ok(new BatchConfirmResultDto
            {
                ConfirmedCount = drafts.Count,
                AttendanceIds = drafts.Select(d => d.AttendanceId).ToList()
            }, outMsg)
        };
    }

    public async Task<AttendanceActionResult<BatchConfirmResultDto>> ReopenCheckOutAsync(int userId)
    {
        var user = await _context.Users.Include(u => u.Roles).FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null) return FailBatch(401, "Không xác thực được người dùng. Vui lòng đăng nhập lại.");
        if (!user.IsActive) return FailBatch(403, "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        if (!HasRole(user, "Staff")) return FailBatch(403, "Chỉ nhân viên chăm sóc mới được mở lại checkout.");

        var today = VietnamTime.Today;
        var now = VietnamTime.Now;
        var myElderlyIds = await GetStaffAssignedElderlyIdsAsync(user.UserId, today);
        if (myElderlyIds.Count == 0)
            return FailBatch(400, "Bạn không có người cao tuổi được phân công hôm nay.");

        var records = await _context.AttendanceRecords
            .Where(a => a.AttendanceDate == today
                        && myElderlyIds.Contains(a.ElderlyId)
                        && a.CheckOutAt != null
                        && a.IsCheckOutConfirmed)
            .ToListAsync();

        if (records.Count == 0)
            return FailBatch(400, "Không còn bản ghi checkout nào có thể mở lại để sửa.");

        var ids = new List<int>();
        foreach (var record in records)
        {
            // Nhớ loại checkout lúc mở sửa (CorrectionReason tạm).
            record.CorrectionReason = WriteReopenBaseline(
                record.IsDropoffConfirmationRequired ? "CheckedOut:Shuttle" : "CheckedOut:Normal");
            record.CheckOutAt = null;
            record.CheckOutTime = null;
            record.CheckedOutBy = null;
            record.PickupPersonId = null;
            record.IsCheckOutConfirmed = false;
            record.Status = "Present";
            record.IsDropoffConfirmationRequired = false;
            record.DropoffConfirmStatus = null;
            record.DropoffConfirmDeadline = null;
            record.DropoffConfirmedAt = null;
            record.DropoffConfirmedBy = null;
            record.Notes = null;
            record.UpdatedAt = now;
            record.UpdatedBy = userId;
            ids.Add(record.AttendanceId);
        }

        await _context.SaveChangesAsync();
        await AuditLogWriter.WriteAsync(_context, userId, "REOPEN_CHECK_OUT_BATCH", nameof(AttendanceRecord), today.ToString("yyyy-MM-dd"), new
        {
            Count = ids.Count,
            Ids = ids
        });
        await _context.SaveChangesAsync();

        return new AttendanceActionResult<BatchConfirmResultDto>
        {
            StatusCode = 200,
            Body = ApiResponse<BatchConfirmResultDto>.Ok(new BatchConfirmResultDto
            {
                ConfirmedCount = ids.Count,
                AttendanceIds = ids
            }, $"Đã mở lại {ids.Count} bản ghi checkout để sửa. Chỉnh rồi chốt sổ lại (chỉ người đổi trạng thái mới nhận thông báo).")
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
        var isFamily = !canViewAll;

        var query = _context.AttendanceRecords
            .AsNoTracking()
            .Where(a => a.AttendanceDate == targetDate && (canViewAll || familyElderlyIds!.Contains(a.ElderlyId)));

        // Gia đình chỉ thấy bản ghi đã xác nhận điểm danh
        if (isFamily)
            query = query.Where(a => a.IsCheckInConfirmed);

        var items = await query
            .OrderBy(a => a.CheckInAt)
            .Select(a => new AttendanceListItemDto
            {
                AttendanceId = a.AttendanceId,
                ElderlyId = a.ElderlyId,
                ElderlyName = a.Elderly.FullName,
                AttendanceDate = a.AttendanceDate,
                CheckInAt = a.CheckInAt,
                CheckOutAt = a.IsCheckOutConfirmed || !isFamily ? a.CheckOutAt : null,
                Status = a.Status,
                CheckedInBy = a.CheckedInBy,
                CheckedOutBy = a.CheckedOutBy,
                RegistrationId = a.RegistrationId,
                IsCheckInConfirmed = a.IsCheckInConfirmed,
                IsCheckOutConfirmed = a.IsCheckOutConfirmed,
                IsDropoffConfirmationRequired = a.IsDropoffConfirmationRequired,
                DropoffConfirmStatus = a.DropoffConfirmStatus,
                DropoffConfirmDeadline = a.DropoffConfirmDeadline,
                DropoffConfirmedAt = a.DropoffConfirmedAt
            })
            .ToListAsync();

        await PopulateHasApprovedShuttleAsync(items);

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
                PickupVerificationNote = a.Notes != null && a.Notes.StartsWith(PhonePickupNotesPrefix) ? a.Notes : null,
                IsCheckInConfirmed = a.IsCheckInConfirmed,
                IsCheckOutConfirmed = a.IsCheckOutConfirmed,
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

        detail.HasApprovedShuttle = await HasApprovedShuttleAsync(detail.ElderlyId);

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

        var assignError = await EnsureStaffCanAttendAsync(user, record.ElderlyId, record.AttendanceDate);
        if (assignError != null)
            return FailDetail(403, assignError);

        var now = VietnamTime.Now;
        var wantAbsent = string.Equals(request.Status, "Absent", StringComparison.OrdinalIgnoreCase);
        var oldIn = record.CheckInAt;
        var oldOut = record.CheckOutAt;
        var oldStatus = record.Status;
        List<int> shuttleConfirmFamilyUserIds = new();

        if (wantAbsent)
        {
            record.Status = "Absent";
            record.CheckInAt = null;
            record.CheckInTime = null;
            record.CheckOutAt = null;
            record.CheckOutTime = null;
            record.CheckedOutBy = null;
            record.PickupPersonId = null;
            if (IsPhonePickupNote(record.Notes)) record.Notes = null;
            record.IsCheckInConfirmed = true;
            record.IsCheckOutConfirmed = false;
            record.IsDropoffConfirmationRequired = false;
            record.DropoffConfirmStatus = null;
            record.DropoffConfirmDeadline = null;
            record.DropoffConfirmedAt = null;
            record.DropoffConfirmedBy = null;
        }
        else
        {
            if (request.CheckInAt == null)
                return FailDetail(400, "Vui lòng nhập giờ check-in (hoặc chọn Vắng).");

            var newCheckIn = NormalizeToUnspecified(request.CheckInAt.Value);
            if (DateOnly.FromDateTime(newCheckIn) != record.AttendanceDate)
                return FailDetail(400, "Giờ check-in phải nằm trong ngày điểm danh.");

            DateTime? newCheckOut = null;
            if (request.ClearCheckOut)
                newCheckOut = null;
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

            record.CheckInAt = newCheckIn;
            record.CheckInTime = TimeOnly.FromDateTime(newCheckIn);
            record.CheckOutAt = newCheckOut;
            record.CheckOutTime = newCheckOut.HasValue ? TimeOnly.FromDateTime(newCheckOut.Value) : null;
            record.Status = newCheckOut.HasValue ? "CheckedOut" : "Present";
            record.IsCheckInConfirmed = true;

            if (newCheckOut == null)
            {
                record.CheckedOutBy = null;
                record.PickupPersonId = null;
                if (IsPhonePickupNote(record.Notes)) record.Notes = null;
                record.IsCheckOutConfirmed = false;
                record.IsDropoffConfirmationRequired = false;
                record.DropoffConfirmStatus = null;
                record.DropoffConfirmDeadline = null;
                record.DropoffConfirmedAt = null;
                record.DropoffConfirmedBy = null;
            }
            else
            {
                record.CheckedOutBy = userId;
                record.IsCheckOutConfirmed = true;
                // Giữ confirm xe nếu trước đó là checkout xe / hoặc vẫn còn SHUTTLE
                shuttleConfirmFamilyUserIds = await GetApprovedShuttleFamilyUserIdsAsync(record.ElderlyId);
                var keepShuttle = record.PickupPersonId == null && !IsPhonePickupNote(record.Notes)
                    && (record.IsDropoffConfirmationRequired || shuttleConfirmFamilyUserIds.Count > 0);
                record.IsDropoffConfirmationRequired = keepShuttle && shuttleConfirmFamilyUserIds.Count > 0;
                record.DropoffConfirmStatus = null;
                record.DropoffConfirmDeadline = null;
                record.DropoffConfirmedAt = null;
                record.DropoffConfirmedBy = null;
                if (record.IsDropoffConfirmationRequired)
                {
                    var deadline = record.AttendanceDate.ToDateTime(new TimeOnly(21, 0));
                    record.DropoffConfirmDeadline = deadline;
                    record.DropoffConfirmStatus = now >= deadline ? "AutoConfirmed" : "Pending";
                    if (record.DropoffConfirmStatus == "AutoConfirmed")
                        record.DropoffConfirmedAt = now;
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
            OldStatus = oldStatus,
            OldCheckInAt = oldIn,
            OldCheckOutAt = oldOut,
            NewStatus = record.Status,
            NewCheckInAt = record.CheckInAt,
            NewCheckOutAt = record.CheckOutAt
        });

        var name = record.Elderly?.FullName ?? "Người cao tuổi";
        var summary = record.Status == "Absent"
            ? $"Điểm danh đã được cập nhật: vắng mặt ngày {record.AttendanceDate:dd/MM/yyyy}."
            : $"Điểm danh đã được cập nhật: đến {record.CheckInAt:HH:mm}"
                + (record.CheckOutAt != null ? $", về {record.CheckOutAt:HH:mm}." : ".");

        await CareLogShared.NotifyFamilyAsync(_context, record.ElderlyId,
            $"Cập nhật điểm danh · {name}", summary,
            "Attendance", nameof(AttendanceRecord), record.AttendanceId);

        if (record.IsDropoffConfirmationRequired &&
            (record.DropoffConfirmStatus == "Pending" || record.DropoffConfirmStatus == "AutoConfirmed"))
        {
            var title = record.DropoffConfirmStatus == "Pending" ? "Xác nhận đã về nhà" : "Đã tự xác nhận đã về nhà";
            var deadlineText = record.DropoffConfirmDeadline?.ToString("HH:mm") ?? "21:00";
            var message = record.DropoffConfirmStatus == "Pending"
                ? $"{name} đã được cập nhật check-out lúc {record.CheckOutAt:HH:mm}. Vui lòng bấm \"Gia đình đã xác nhận\" trước {deadlineText}."
                : $"{name} đã được hệ thống tự xác nhận đã về nhà do quá hạn {deadlineText}.";
            await CareLogShared.AddNotificationsAsync(_context, shuttleConfirmFamilyUserIds, title, message,
                "DropoffConfirm", "Attendance", record.AttendanceId);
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
                Body = ApiResponse<AttendanceDetailDto>.Ok(MapDetail(record), "Gia đình đã xác nhận.")
            };
        }

        return FailDetail(400, "Hiện tại chưa hỗ trợ báo sai xác nhận đã về nhà.");
    }

    /// <summary>
    /// Job nền: tự chuyển Pending → AutoConfirmed nếu quá 21:00 (giờ VN) mà gia đình chưa xác nhận.
    /// </summary>
    public async Task<int> AutoConfirmDropoffDueAsync(CancellationToken cancellationToken = default)
    {
        var now = VietnamTime.Now;
        var today = VietnamTime.Today;
        var deadlineToday = today.ToDateTime(new TimeOnly(21, 0));
        var count = 0;

        // 1) Bản ghi Pending confirm cũ (nếu còn)
        var duePending = await _context.AttendanceRecords
            .Include(a => a.Elderly)
            .Where(a =>
                a.IsDropoffConfirmationRequired
                && a.DropoffConfirmStatus == "Pending"
                && a.DropoffConfirmDeadline != null
                && a.DropoffConfirmDeadline <= now)
            .ToListAsync(cancellationToken);

        foreach (var record in duePending)
        {
            record.DropoffConfirmStatus = "AutoConfirmed";
            record.DropoffConfirmedAt = record.DropoffConfirmDeadline;
            record.DropoffConfirmedBy = null;
            count++;

            var shuttleFamilyUserIds = await GetApprovedShuttleFamilyUserIdsAsync(record.ElderlyId);
            if (shuttleFamilyUserIds.Count > 0)
            {
                var elderlyName = record.Elderly?.FullName ?? "Người cao tuổi";
                await CareLogShared.AddNotificationsAsync(
                    _context,
                    shuttleFamilyUserIds,
                    "Đã tự xác nhận đã về nhà",
                    $"{elderlyName} đã được hệ thống tự xác nhận đã về nhà do quá hạn 21:00.",
                    "DropoffConfirm",
                    "Attendance",
                    record.AttendanceId
                );
            }
        }

        // 2) SHUTTLE còn đang Present sau 21:00 mà gia đình chưa checkout → tự checkout
        if (now >= deadlineToday)
        {
            var stillPresent = await _context.AttendanceRecords
                .Include(a => a.Elderly)
                .Where(a =>
                    a.AttendanceDate == today
                    && a.IsCheckInConfirmed
                    && a.Status == "Present"
                    && a.CheckOutAt == null)
                .ToListAsync(cancellationToken);

            foreach (var record in stillPresent)
            {
                if (!await HasApprovedShuttleAsync(record.ElderlyId))
                    continue;

                record.CheckOutAt = now;
                record.CheckOutTime = TimeOnly.FromDateTime(now);
                record.Status = "CheckedOut";
                record.IsCheckOutConfirmed = true;
                record.IsDropoffConfirmationRequired = true;
                record.DropoffConfirmDeadline = deadlineToday;
                record.DropoffConfirmStatus = "AutoConfirmed";
                record.DropoffConfirmedAt = now;
                record.DropoffConfirmedBy = null;
                record.Notes = "Hệ thống tự checkout xe đưa đón do gia đình chưa checkout trước 21:00.";
                count++;

                var shuttleFamilyUserIds = await GetApprovedShuttleFamilyUserIdsAsync(record.ElderlyId);
                var elderlyName = record.Elderly?.FullName ?? "Người cao tuổi";
                if (shuttleFamilyUserIds.Count > 0)
                {
                    await CareLogShared.AddNotificationsAsync(
                        _context,
                        shuttleFamilyUserIds,
                        "Đã tự checkout xe đưa đón",
                        $"{elderlyName} đã được hệ thống tự checkout (xe đưa đón) do quá 21:00 mà chưa có xác nhận về nhà.",
                        "DropoffConfirm",
                        "Attendance",
                        record.AttendanceId
                    );
                }
            }
        }

        if (count > 0)
            await _context.SaveChangesAsync(cancellationToken);
        return count;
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
                IsCheckInConfirmed = a.IsCheckInConfirmed,
                IsCheckOutConfirmed = a.IsCheckOutConfirmed,
                IsDropoffConfirmationRequired = a.IsDropoffConfirmationRequired,
                DropoffConfirmStatus = a.DropoffConfirmStatus,
                DropoffConfirmDeadline = a.DropoffConfirmDeadline,
                DropoffConfirmedAt = a.DropoffConfirmedAt
            })
            .ToListAsync();

        await PopulateHasApprovedShuttleAsync(items);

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
                     && a.IsCheckInConfirmed
                     && a.Status == "Present"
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
                IsCheckInConfirmed = a.IsCheckInConfirmed,
                IsCheckOutConfirmed = a.IsCheckOutConfirmed,
                IsDropoffConfirmationRequired = a.IsDropoffConfirmationRequired,
                DropoffConfirmStatus = a.DropoffConfirmStatus,
                DropoffConfirmDeadline = a.DropoffConfirmDeadline,
                DropoffConfirmedAt = a.DropoffConfirmedAt
            })
            .ToListAsync();

        await PopulateHasApprovedShuttleAsync(items);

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

    /// <summary>Only the staff assigned to the elder today may view their pickup identity details.</summary>
    public async Task<bool> CanViewPickupIdentityAsync(int userId, int elderlyId)
    {
        var user = await _context.Users.AsNoTracking().Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.UserId == userId);
        if (user == null || !user.IsActive || !HasRole(user, "Staff")) return false;
        var today = VietnamTime.Today;
        return await EnsureStaffCanAttendAsync(user, elderlyId, today) == null
            && await IsStaffAssignedToElderlyAsync(userId, elderlyId, today);
    }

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

    private static bool IsPhonePickupNote(string? notes) =>
        notes?.StartsWith(PhonePickupNotesPrefix, StringComparison.Ordinal) == true;

    private Task<bool> HasApprovedShuttleAsync(int elderlyId) =>
        _context.AddServiceRegistrations.AsNoTracking().AnyAsync(r =>
            r.ElderlyId == elderlyId
            && r.Status == "Approved"
            && r.AddService.Code == "SHUTTLE");

    private async Task PopulateHasApprovedShuttleAsync(List<AttendanceListItemDto> items)
    {
        if (items.Count == 0) return;
        var ids = items.Select(i => i.ElderlyId).Distinct().ToList();
        var shuttleIds = await _context.AddServiceRegistrations.AsNoTracking()
            .Where(r => ids.Contains(r.ElderlyId) && r.Status == "Approved" && r.AddService.Code == "SHUTTLE")
            .Select(r => r.ElderlyId)
            .Distinct()
            .ToListAsync();
        var set = shuttleIds.ToHashSet();
        foreach (var item in items)
            item.HasApprovedShuttle = set.Contains(item.ElderlyId);
    }

    private async Task<List<int>> GetStaffAssignedElderlyIdsAsync(int staffUserId, DateOnly date)
    {
        var planIds = await _context.DailySchedulePlans
            .AsNoTracking()
            .Where(p => p.PlanDate == date && (p.Status == "Published" || p.Status == "Confirmed"))
            .Select(p => p.PlanId)
            .ToListAsync();
        if (planIds.Count == 0) return new List<int>();

        var fromGroup = await _context.CareGroupMembers.AsNoTracking()
            .Where(m => planIds.Contains(m.Group.PlanId) && m.Group.StaffId == staffUserId)
            .Select(m => m.ElderlyId)
            .ToListAsync();
        var fromAssign = await _context.StaffCareAssignments.AsNoTracking()
            .Where(a => planIds.Contains(a.PlanId) && a.StaffId == staffUserId)
            .Select(a => a.ElderlyId)
            .ToListAsync();
        return fromGroup.Concat(fromAssign).Distinct().ToList();
    }

    /// <summary>Baseline tạm khi Sửa (lưu CorrectionReason, không thêm cột). Format: BASELINE:Present|Absent|CheckedOut:Normal|CheckedOut:Shuttle</summary>
    private const string ReopenBaselinePrefix = "BASELINE:";

    private static string WriteReopenBaseline(string key) => ReopenBaselinePrefix + key;

    private static string? ReadReopenBaseline(string? correctionReason) =>
        !string.IsNullOrEmpty(correctionReason) && correctionReason.StartsWith(ReopenBaselinePrefix, StringComparison.Ordinal)
            ? correctionReason[ReopenBaselinePrefix.Length..]
            : null;

    private async Task<List<int>> GetApprovedShuttleFamilyUserIdsAsync(int elderlyId)
    {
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

    private static AttendanceActionResult<BatchConfirmResultDto> FailBatch(int statusCode, string message) => new()
    {
        StatusCode = statusCode,
        Body = ApiResponse<BatchConfirmResultDto>.Fail(message)
    };

    private static CheckInResponseDto MapCheckIn(AttendanceRecord record) => new()
    {
        AttendanceId = record.AttendanceId,
        ElderlyId = record.ElderlyId,
        AttendanceDate = record.AttendanceDate,
        CheckInAt = record.CheckInAt,
        Status = record.Status,
        IsCheckInConfirmed = record.IsCheckInConfirmed
    };

    private static CheckOutResponseDto MapCheckOut(AttendanceRecord record) => new()
    {
        AttendanceId = record.AttendanceId,
        ElderlyId = record.ElderlyId,
        AttendanceDate = record.AttendanceDate,
        CheckInAt = record.CheckInAt,
        CheckOutAt = record.CheckOutAt ?? default,
        Status = record.Status,
        IsCheckOutConfirmed = record.IsCheckOutConfirmed,
        IsDropoffConfirmationRequired = record.IsDropoffConfirmationRequired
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
        PickupVerificationNote = IsPhonePickupNote(record.Notes) ? record.Notes : null,
        IsCheckInConfirmed = record.IsCheckInConfirmed,
        IsCheckOutConfirmed = record.IsCheckOutConfirmed,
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
