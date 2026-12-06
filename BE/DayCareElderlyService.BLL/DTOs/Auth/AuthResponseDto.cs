namespace DayCareElderlyService.BLL.DTOs.Auth;

public class AuthResponseDto
{
    public string Token { get; set; } = string.Empty;
    public string TokenType { get; set; } = "Bearer";
    public DateTime ExpiresAt { get; set; }
    public bool IsNewUser { get; set; }
    /// <summary>Chỉ có khi đăng nhập có "Ghi nhớ đăng nhập" (hoặc khi làm mới token)</summary>
    public string? RefreshToken { get; set; }
    public DateTime? RefreshTokenExpiresAt { get; set; }
    public UserDto User { get; set; } = null!;
}
