namespace DayCareElderlyService.BLL.DTOs.Auth;

public class GoogleLoginRequestDto
{
    /// <summary>Google ID Token (credential JWT từ Google Identity Services)</summary>
    public string? IdToken { get; set; }

    /// <summary>Tùy chọn: Google OAuth Access Token nếu đăng nhập bằng popup OAuth2</summary>
    public string? AccessToken { get; set; }
}

public class GoogleAuthConfigDto
{
    public bool Enabled { get; set; }
    public string ClientId { get; set; } = string.Empty;
}
