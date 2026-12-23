using DayCareElderlyService.BLL.Common;
using Microsoft.AspNetCore.Mvc;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Controller gốc dùng chung: đổi ApiResponse thành mã HTTP.
/// - Thất bại: chọn mã theo ErrorCode (400, 403, 404, 409, 503).
/// - Thành công: 200 (mặc định), 201 (tạo mới), 202 (nhận xử lý, chạy nền), 204 (không có nội dung).
/// Controller chỉ cần <c>return ToResult(await _service.XxxAsync(...));</c> hoặc <c>ToCreated(...)</c>.
/// </summary>
public abstract class ApiControllerBase : ControllerBase
{
    /// <summary>200 OK khi thành công.</summary>
    protected IActionResult ToResult<T>(ApiResponse<T> response) =>
        Respond(response, StatusCodes.Status200OK);

    /// <summary>201 Created khi tạo mới thành công (POST tạo bản ghi, tải ảnh lên).</summary>
    protected IActionResult ToCreated<T>(ApiResponse<T> response) =>
        Respond(response, StatusCodes.Status201Created);

    /// <summary>202 Accepted khi hệ thống đã nhận yêu cầu nhưng xử lý sau (job nền, gửi thông báo...).</summary>
    protected IActionResult ToAccepted<T>(ApiResponse<T> response) =>
        Respond(response, StatusCodes.Status202Accepted);

    /// <summary>
    /// 204 No Content: thành công, không trả body. Chỉ dùng cho API mà client KHÔNG đọc body
    /// (client web/mobile hiện coi "không có JSON" là lỗi).
    /// </summary>
    protected IActionResult ToNoContent<T>(ApiResponse<T> response) =>
        response.Success ? NoContent() : Respond(response, StatusCodes.Status200OK);

    private IActionResult Respond<T>(ApiResponse<T> response, int successStatus) =>
        StatusCode(response.Success ? successStatus : FailureStatusOf(response), response);

    private static int FailureStatusOf<T>(ApiResponse<T> response) => response.ErrorCode switch
    {
        ErrorCodes.NotFound => StatusCodes.Status404NotFound,
        ErrorCodes.AccessDenied => StatusCodes.Status403Forbidden,
        ErrorCodes.Conflict => StatusCodes.Status409Conflict,
        ErrorCodes.Unavailable => StatusCodes.Status503ServiceUnavailable,
        _ when response.Errors?.Contains("INCIDENT_NOT_FOUND") == true => StatusCodes.Status404NotFound,
        _ => StatusCodes.Status400BadRequest // Validation, BusinessRule và code cũ chưa gán mã
    };
}
