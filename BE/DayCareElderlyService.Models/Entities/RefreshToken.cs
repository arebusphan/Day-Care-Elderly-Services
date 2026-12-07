namespace DayCareElderlyService.Models.Entities;

/// <summary>
/// Refresh token cho "Ghi nhớ đăng nhập" (mỗi thiết bị 1 dòng).
/// Chỉ lưu SHA-256 của token. Mỗi lần dùng thì thu hồi và cấp token mới (xoay vòng).
/// PasswordStamp = SHA-256 của mật khẩu băm lúc cấp: đổi / đặt lại mật khẩu ở bất kỳ đâu thì token cũ hết dùng được.
/// </summary>
public class RefreshToken
{
    public int RefreshTokenId { get; set; }
    public int UserId { get; set; }
    public string TokenHash { get; set; } = null!;
    public string PasswordStamp { get; set; } = null!;
    public string? DeviceName { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? LastUsedAt { get; set; }
    public DateTime? RevokedAt { get; set; }

    public virtual User User { get; set; } = null!;
}
