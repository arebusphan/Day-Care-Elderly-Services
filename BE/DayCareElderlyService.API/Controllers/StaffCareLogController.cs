using System.Security.Claims;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.CareLog;
using DayCareElderlyService.BLL.DTOs.Schedule;
using DayCareElderlyService.BLL.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Care log phía nhân viên: ghi care log, đo chỉ số, cho uống thuốc, sự cố, chốt ngày
/// </summary>
[ApiController]
[Route("api/staff")]
[Authorize(Roles = "Staff,Admin")]
public class StaffCareLogController : ApiControllerBase
{
    private readonly ICareLogService _careLogService;

    public StaffCareLogController(ICareLogService careLogService)
    {
        _careLogService = careLogService;
    }

    /// <summary>
    /// Danh sách người cao tuổi đã check-in hôm nay ở trung tâm của nhân viên
    /// </summary>
    [HttpGet("elderly/today")]
    [ProducesResponseType(typeof(ApiResponse<List<StaffElderlyTodayDto>>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetTodayElderly() =>
        RunAsync(userId => _careLogService.GetTodayElderlyAsync(userId), "lấy danh sách người cao tuổi hôm nay");

    /// <summary>
    /// Việc làm hôm nay: hoạt động trong lịch và các cụ cần ghi care log cho từng hoạt động
    /// </summary>
    [HttpGet("care-logs/today-activities")]
    public Task<IActionResult> GetTodayActivities() =>
        RunAsync(userId => _careLogService.GetTodayActivitiesAsync(userId), "lấy việc làm hôm nay");

    /// <summary>
    /// Lịch hoạt động theo gói của cụ trong ngày (mặc định hôm nay) + trạng thái từng hoạt động
    /// </summary>
    [HttpGet("care-logs/{elderlyId:int}/schedule")]
    [ProducesResponseType(typeof(ApiResponse<ScheduleDayDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetSchedule(int elderlyId, [FromQuery] DateOnly? date) =>
        RunAsync(userId => _careLogService.GetScheduleAsync(userId, elderlyId, date), "lấy lịch hoạt động");

    /// <summary>
    /// Tổng kết tuần T2–T7 chứa ngày đã chọn: số buổi, số phút theo hoạt động
    /// </summary>
    [HttpGet("care-logs/{elderlyId:int}/schedule/week")]
    [ProducesResponseType(typeof(ApiResponse<ScheduleWeekDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetScheduleWeek(int elderlyId, [FromQuery] DateOnly? date) =>
        RunAsync(userId => _careLogService.GetScheduleWeekAsync(userId, elderlyId, date), "lấy tổng kết tuần");

    /// <summary>
    /// Care log 1 ngày của 1 cụ (mặc định hôm nay), gồm cả mục nội bộ
    /// </summary>
    [HttpGet("care-logs/{elderlyId:int}")]
    [ProducesResponseType(typeof(ApiResponse<CareLogDayDto>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetDay(int elderlyId, [FromQuery] DateOnly? date) =>
        RunAsync(userId => _careLogService.GetDayAsync(userId, elderlyId, date), "lấy care log");

    [HttpGet("care-logs/{elderlyId:int}/additional-services")]
    public Task<IActionResult> GetAdditionalServices(int elderlyId, [FromQuery] DateOnly? date) =>
        RunAsync(userId => _careLogService.GetAdditionalServicesAsync(userId, elderlyId, date), "lấy dịch vụ bổ sung trong care log");

    [HttpPost("care-logs/{elderlyId:int}/additional-services")]
    public Task<IActionResult> RecordAdditionalService(int elderlyId, [FromBody] RecordAdditionalServiceCareDto dto) =>
        RunAsync(userId => _careLogService.RecordAdditionalServiceAsync(userId, elderlyId, dto), "ghi dịch vụ bổ sung trong care log");

    [HttpPost("care-logs/additional-services/{careLogId:int}/confirm-payment")]
    public Task<IActionResult> ConfirmAdditionalServicePayment(int careLogId, [FromBody] ConfirmAdditionalServicePaymentDto dto) =>
        RunAsync(userId => _careLogService.ConfirmAdditionalServicePaymentAsync(userId, careLogId, dto), "xác nhận thu tiền dịch vụ bổ sung");

    /// <summary>
    /// Ghi 1 mục care log: MEAL, HYGIENE, NAP, MOOD, ACTIVITY, NOTE
    /// </summary>
    [HttpPost("care-logs/{elderlyId:int}")]
    [ProducesResponseType(typeof(ApiResponse<CareLogEntryDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiResponse<CareLogEntryDto>), StatusCodes.Status400BadRequest)]
    public Task<IActionResult> AddEntry(int elderlyId, [FromBody] CreateCareLogEntryDto dto) =>
        RunAsync(userId => _careLogService.AddEntryAsync(userId, elderlyId, dto), "ghi care log", created: true);

    /// <summary>
    /// Sửa nội dung mục nhật ký do chính mình ghi hôm nay (trước khi chốt ngày); không đổi loại mục
    /// </summary>
    [HttpPut("care-logs/entries/{careLogId:int}")]
    [ProducesResponseType(typeof(ApiResponse<CareLogEntryDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<CareLogEntryDto>), StatusCodes.Status400BadRequest)]
    public Task<IActionResult> UpdateEntry(int careLogId, [FromBody] UpdateCareLogEntryDto dto) =>
        RunAsync(userId => _careLogService.UpdateEntryAsync(userId, careLogId, dto), "sửa care log");

    /// <summary>
    /// Đính kèm ảnh cho 1 mục care log hôm nay (jpg/png/webp, tối đa 5MB/ảnh, 5 ảnh/mục). Ảnh lưu trên Cloudinary.
    /// </summary>
    [HttpPost("care-logs/entries/{careLogId:int}/photos")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(30 * 1024 * 1024)]
    [ProducesResponseType(typeof(ApiResponse<List<CareLogPhotoDto>>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiResponse<List<CareLogPhotoDto>>), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UploadPhotos(int careLogId, [FromForm] List<IFormFile> files, [FromForm] string? reason)
    {
        var uploads = files.Select(f => new PhotoUploadFile
        {
            Content = f.OpenReadStream(),
            FileName = f.FileName,
            ContentType = f.ContentType ?? string.Empty,
            Length = f.Length
        }).ToList();

        try
        {
            return await RunAsync(userId => _careLogService.AddPhotosAsync(userId, careLogId, uploads, reason), "tải ảnh", created: true);
        }
        finally
        {
            foreach (var upload in uploads)
            {
                upload.Content.Dispose();
            }
        }
    }

    /// <summary>
    /// Đính kèm 1 video ngắn cho mục care log hôm nay (mp4/mov/webm, tối đa 50MB, 60 giây, 1 video/mục) để gửi gia đình xem.
    /// Video lưu trên Cloudinary; xoá bằng API xoá ảnh (care-logs/photos/{id}).
    /// </summary>
    [HttpPost("care-logs/entries/{careLogId:int}/videos")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(55 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 55 * 1024 * 1024)]
    [ProducesResponseType(typeof(ApiResponse<CareLogPhotoDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiResponse<CareLogPhotoDto>), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UploadVideo(int careLogId, IFormFile? file, [FromForm] string? reason)
    {
        if (file == null)
        {
            return BadRequest(ApiResponse<CareLogPhotoDto>.Fail("Vui lòng chọn video."));
        }

        var upload = new PhotoUploadFile
        {
            Content = file.OpenReadStream(),
            FileName = file.FileName,
            ContentType = file.ContentType ?? string.Empty,
            Length = file.Length
        };

        try
        {
            return await RunAsync(userId => _careLogService.AddVideoAsync(userId, careLogId, upload, reason), "tải video", created: true);
        }
        finally
        {
            upload.Content.Dispose();
        }
    }

    /// <summary>
    /// Xoá 1 ảnh của care log hôm nay (chưa chốt). Xoá cả trên Cloudinary.
    /// </summary>
    [HttpDelete("care-logs/photos/{photoId:int}")]
    [ProducesResponseType(typeof(ApiResponse<bool>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<bool>), StatusCodes.Status400BadRequest)]
    public Task<IActionResult> DeletePhoto(int photoId, [FromQuery] string? reason) =>
        RunAsync(userId => _careLogService.DeletePhotoAsync(userId, photoId, reason), "xoá ảnh");

    /// <summary>
    /// Đo chỉ số (điều dưỡng). Vượt ngưỡng thì tạo sự cố VITALS_ALERT và báo gia đình.
    /// </summary>
    [HttpPost("care-logs/{elderlyId:int}/vitals")]
    [ProducesResponseType(typeof(ApiResponse<VitalsResultDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<VitalsResultDto>), StatusCodes.Status400BadRequest)]
    public Task<IActionResult> RecordVitals(int elderlyId, [FromBody] RecordVitalsDto dto) =>
        RunAsync(userId => _careLogService.RecordVitalsAsync(userId, elderlyId, dto), "ghi chỉ số");

    /// <summary>
    /// CL-06: xác nhận phần y tế xong (đã đo chỉ số, đã ghi nhận hết liều thuốc tới giờ).
    /// </summary>
    [HttpPost("care-logs/{elderlyId:int}/medical-done")]
    [ProducesResponseType(typeof(ApiResponse<CareLogEntryDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<CareLogEntryDto>), StatusCodes.Status400BadRequest)]
    public Task<IActionResult> MarkMedicalDone(int elderlyId, [FromBody] CareLogDayActionDto? dto) =>
        RunAsync(userId => _careLogService.MarkMedicalDoneAsync(userId, elderlyId, dto ?? new CareLogDayActionDto()), "xác nhận y tế");

    /// <summary>
    /// CL-06: chốt care log trong ngày. Sau khi chốt, staff không ghi thêm được.
    /// </summary>
    [HttpPost("care-logs/{elderlyId:int}/close")]
    [ProducesResponseType(typeof(ApiResponse<CareLogEntryDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<CareLogEntryDto>), StatusCodes.Status400BadRequest)]
    public Task<IActionResult> CloseDay(int elderlyId, [FromBody] CareLogDayActionDto? dto) =>
        RunAsync(userId => _careLogService.CloseDayAsync(userId, elderlyId, dto ?? new CareLogDayActionDto()), "chốt care log");

    /// <summary>
    /// Thuốc đến hạn hôm nay. Lọc status: Pending, Given, Refused, Missed.
    /// </summary>
    [HttpGet("doses/today")]
    [ProducesResponseType(typeof(ApiResponse<List<DoseDto>>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetTodayDoses([FromQuery] string? status) =>
        RunAsync(userId => _careLogService.GetTodayDosesAsync(userId, status), "lấy danh sách thuốc hôm nay");

    /// <summary>
    /// Ghi nhận cho uống thuốc (điều dưỡng): Given / Refused / Missed
    /// </summary>
    [HttpPatch("doses/{medicationRecordId:int}")]
    [ProducesResponseType(typeof(ApiResponse<DoseDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<DoseDto>), StatusCodes.Status400BadRequest)]
    public Task<IActionResult> UpdateDose(int medicationRecordId, [FromBody] UpdateDoseDto dto) =>
        RunAsync(userId => _careLogService.UpdateDoseAsync(userId, medicationRecordId, dto), "ghi nhận thuốc");

    /// <summary>
    /// Sự cố / cảnh báo của trung tâm trong N ngày gần nhất (mặc định 30). Lọc theo status: Open, InProgress, Resolved.
    /// </summary>
    [HttpGet("incidents")]
    [ProducesResponseType(typeof(ApiResponse<List<IncidentDto>>), StatusCodes.Status200OK)]
    public Task<IActionResult> GetIncidents([FromQuery] string? status, [FromQuery] int days = 30) =>
        RunAsync(userId => _careLogService.GetIncidentsAsync(userId, status, days), "lấy danh sách sự cố");

    /// <summary>
    /// Báo sự cố. IncidentType STROKE (nghi tái phát) / LOST (mất dấu cụ) là khẩn cấp.
    /// </summary>
    [HttpPost("incidents")]
    [ProducesResponseType(typeof(ApiResponse<IncidentDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<IncidentDto>), StatusCodes.Status400BadRequest)]
    public Task<IActionResult> CreateIncident([FromBody] CreateIncidentDto dto) =>
        RunAsync(userId => _careLogService.CreateIncidentAsync(userId, dto), "báo sự cố");

    /// <summary>Quyền theo chức vụ của người đang đăng nhập (để giao diện ẩn/hiện nút).</summary>
    [HttpGet("permissions")]
    public async Task<IActionResult> GetPermissions([FromServices] DayCareElderlyService.Models.Data.AppDbContext db)
    {
        int.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value, out var userId);
        var access = await StaffAccess.LoadAsync(db, userId);
        return Ok(ApiResponse<object>.Ok(new
        {
            access.IsHeadDoctor,
            access.IsHeadNurse,
            access.CanManageMedicationPlans,
            access.CanDeleteIncident
        }, "Lấy quyền thành công."));
    }

    /// <summary>
    /// Nhận xử lý (InProgress) hoặc đóng (Resolved + resolutionNotes) sự cố
    /// </summary>
    [HttpPatch("incidents/{incidentId:int}")]
    [IncidentAccess]
    [ProducesResponseType(typeof(ApiResponse<IncidentDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<IncidentDto>), StatusCodes.Status400BadRequest)]
    public Task<IActionResult> UpdateIncident(int incidentId, [FromBody] UpdateIncidentDto dto) =>
        RunAsync(userId => _careLogService.UpdateIncidentAsync(userId, incidentId, dto), "cập nhật sự cố");

    private int? GetCurrentUserId()
    {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier)
                 ?? User.FindFirstValue("sub")
                 ?? User.FindFirstValue("id")
                 ?? User.FindFirst("nameid")?.Value;

        if (int.TryParse(idStr, out var id))
        {
            return id;
        }
        return null;
    }

    /// <summary>
    /// Lấy userId từ token, gọi service, đổi kết quả thành mã HTTP (ToResult).
    /// Không còn try/catch: lỗi bất ngờ do GlobalExceptionHandler bắt (500 / 503).
    /// </summary>
    private async Task<IActionResult> RunAsync<T>(Func<int, Task<ApiResponse<T>>> action, string actionName, bool created = false)
    {
        var userId = GetCurrentUserId();
        if (userId == null)
        {
            return Unauthorized(ApiResponse<T>.Fail(
                "Không xác thực được người dùng. Vui lòng đăng nhập lại.", ErrorCodes.Unauthorized));
        }

        var result = await action(userId.Value);
        return created ? ToCreated(result) : ToResult(result);
    }
}
