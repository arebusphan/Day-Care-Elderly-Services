using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.DTOs.Auth;

public class LoginRequestDto
{
    [Required(ErrorMessage = "Email là bắt buộc.")]
    [EmailAddress(ErrorMessage = "Email không đúng định dạng.")]
    public string Email { get; set; } = null!;

    [Required(ErrorMessage = "Mật khẩu là bắt buộc.")]
    public string Password { get; set; } = null!;

    /// <summary>Ghi nhớ đăng nhập: cấp thêm refresh token (mặc định 30 ngày) cho thiết bị này</summary>
    public bool RememberMe { get; set; }

    /// <summary>Tên thiết bị (tuỳ chọn), vd "Android", "Web"</summary>
    [MaxLength(120)]
    public string? DeviceName { get; set; }
}

/// <summary>Đổi refresh token lấy access token mới (hoặc thu hồi khi đăng xuất)</summary>
public class RefreshTokenRequestDto
{
    [Required(ErrorMessage = "Thiếu refresh token.")]
    public string RefreshToken { get; set; } = null!;
}
