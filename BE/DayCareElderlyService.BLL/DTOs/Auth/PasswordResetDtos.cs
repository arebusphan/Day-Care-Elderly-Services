using System.ComponentModel.DataAnnotations;

namespace DayCareElderlyService.BLL.DTOs.Auth;

/// <summary>Bước 1 quên mật khẩu: gửi mã 6 số tới email</summary>
public class ForgotPasswordDto
{
    [Required(ErrorMessage = "Email là bắt buộc.")]
    [EmailAddress(ErrorMessage = "Email không đúng định dạng.")]
    [StringLength(256)]
    public string Email { get; set; } = null!;
}

/// <summary>Bước 2: nhập mã + mật khẩu mới (cùng quy tắc mật khẩu khi đăng ký)</summary>
public class ResetPasswordDto
{
    [Required(ErrorMessage = "Email là bắt buộc.")]
    [EmailAddress(ErrorMessage = "Email không đúng định dạng.")]
    [StringLength(256)]
    public string Email { get; set; } = null!;

    [Required(ErrorMessage = "Vui lòng nhập mã xác nhận.")]
    [RegularExpression(@"^\d{6}$", ErrorMessage = "Mã xác nhận gồm 6 chữ số.")]
    public string Code { get; set; } = null!;

    [Required(ErrorMessage = "Mật khẩu mới là bắt buộc.")]
    [MinLength(8, ErrorMessage = "Mật khẩu mới phải có ít nhất 8 ký tự.")]
    [RegularExpression(@"^(?=.*[A-Za-z])(?=.*[0-9]).+$", ErrorMessage = "Mật khẩu mới phải có cả chữ và số.")]
    [StringLength(100)]
    public string NewPassword { get; set; } = null!;

    [Compare("NewPassword", ErrorMessage = "Xác nhận mật khẩu mới không khớp.")]
    public string? ConfirmNewPassword { get; set; }
}
