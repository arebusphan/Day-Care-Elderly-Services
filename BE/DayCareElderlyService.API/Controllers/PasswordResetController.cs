using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.Auth;
using DayCareElderlyService.BLL.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DayCareElderlyService.API.Controllers;

/// <summary>
/// Quên mật khẩu tự phục vụ qua email (mã 6 số, 15 phút). Admin vẫn đặt lại được ở Quản Lý Người Dùng.
/// </summary>
[ApiController]
[Route("api/auth")]
[AllowAnonymous]
public class PasswordResetController : ControllerBase
{
    private readonly PasswordResetService _service;

    public PasswordResetController(PasswordResetService service)
    {
        _service = service;
    }

    /// <summary>Gửi mã đặt lại mật khẩu tới email (luôn trả cùng một câu, không cho dò email)</summary>
    [HttpPost("forgot-password")]
    public async Task<IActionResult> Forgot([FromBody] ForgotPasswordDto dto, CancellationToken ct) =>
        Ok(await _service.RequestAsync(dto, ct));

    /// <summary>Đặt mật khẩu mới bằng mã đã nhận qua email</summary>
    [HttpPost("reset-password")]
    public async Task<IActionResult> Reset([FromBody] ResetPasswordDto dto, CancellationToken ct)
    {
        var result = await _service.ResetAsync(dto, ct);
        return result.Success ? Ok(result) : BadRequest(result);
    }
}
