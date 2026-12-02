namespace DayCareElderlyService.Models.Entities;

/// <summary>
/// Mã 6 số đặt lại mật khẩu gửi qua email (quên mật khẩu).
/// Chỉ lưu bản băm của mã; hết hạn sau 15 phút, dùng 1 lần, sai quá 5 lần thì hủy.
/// </summary>
public class PasswordResetCode
{
    public int ResetId { get; set; }
    public int UserId { get; set; }
    /// <summary>SHA-256 (hex) của "{UserId}:{mã}" — không lưu mã gốc</summary>
    public string CodeHash { get; set; } = null!;
    public DateTime ExpiresAt { get; set; }
    public int Attempts { get; set; }
    public DateTime? UsedAt { get; set; }
    public DateTime CreatedAt { get; set; }

    public virtual User User { get; set; } = null!;
}
