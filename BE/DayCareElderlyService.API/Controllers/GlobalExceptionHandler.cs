using DayCareElderlyService.BLL.Common;
using Microsoft.AspNetCore.Diagnostics;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Bắt mọi lỗi chưa xử lý ở MỘT chỗ: ghi log và trả cùng dạng ApiResponse
/// (thay cho try/catch lặp lại trong từng controller).
/// </summary>
public class GlobalExceptionHandler : IExceptionHandler
{
    private readonly ILogger<GlobalExceptionHandler> _logger;
    private readonly IHostEnvironment _environment;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger, IHostEnvironment environment)
    {
        _logger = logger;
        _environment = environment;
    }

    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        _logger.LogError(exception, "Lỗi chưa xử lý: {Method} {Path}", context.Request.Method, context.Request.Path);

        var (status, code, message) = exception switch
        {
            // Dịch vụ ngoài (PayOS, Cloudinary, email...) không phản hồi hoặc quá thời gian chờ
            HttpRequestException or TaskCanceledException => (
                StatusCodes.Status503ServiceUnavailable,
                ErrorCodes.Unavailable,
                "Dịch vụ bên ngoài đang tạm thời không phản hồi. Vui lòng thử lại sau."),
            _ => (
                StatusCodes.Status500InternalServerError,
                ErrorCodes.Internal,
                "Đã xảy ra lỗi hệ thống. Vui lòng thử lại.")
        };

        context.Response.StatusCode = status;
        await context.Response.WriteAsJsonAsync(
            ApiResponse<object>.Fail(_environment.IsDevelopment() ? exception.GetBaseException().Message : message, code),
            cancellationToken);
        return true;
    }
}
