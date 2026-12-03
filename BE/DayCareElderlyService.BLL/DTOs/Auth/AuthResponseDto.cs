namespace DayCareElderlyService.BLL.DTOs.Auth;

public class AuthResponseDto
{
    public string Token { get; set; } = string.Empty;
    public string TokenType { get; set; } = "Bearer";
    public DateTime ExpiresAt { get; set; }
    public bool IsNewUser { get; set; }
    public UserDto User { get; set; } = null!;
}
