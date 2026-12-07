using System.Security.Cryptography;
using System.Text;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace DayCareElderlyService.BLL.Security;

/// <summary>
/// Lưu / xoay vòng / thu hồi refresh token ("Ghi nhớ đăng nhập").
/// Token gốc chỉ trả cho client 1 lần; DB chỉ giữ SHA-256.
/// </summary>
public class RefreshTokenStore
{
    private const int MaxActivePerUser = 10;
    private readonly AppDbContext _context;
    private readonly int _days;

    public RefreshTokenStore(AppDbContext context, IConfiguration configuration)
    {
        _context = context;
        _days = int.TryParse(configuration["JwtSettings:RefreshTokenDays"], out var d) && d > 0 ? d : 30;
    }

    public static string Hash(string value) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    /// <summary>Đổi mật khẩu (ở bất kỳ đâu) thì dấu này đổi → token cũ hết hiệu lực.</summary>
    public static string StampOf(User user) => Hash(user.PasswordHash);

    public async Task<(string Token, DateTime ExpiresAt)> IssueAsync(User user, string? deviceName, CancellationToken ct = default)
    {
        var raw = Base64Url(RandomNumberGenerator.GetBytes(48));
        var now = DateTime.UtcNow;
        var entity = new RefreshToken
        {
            UserId = user.UserId,
            TokenHash = Hash(raw),
            PasswordStamp = StampOf(user),
            DeviceName = string.IsNullOrWhiteSpace(deviceName) ? null : deviceName.Trim()[..Math.Min(deviceName.Trim().Length, 120)],
            CreatedAt = now,
            ExpiresAt = now.AddDays(_days),
        };
        _context.RefreshTokens.Add(entity);

        // Giữ tối đa 10 thiết bị; dọn token hết hạn / đã thu hồi quá 7 ngày
        var old = await _context.RefreshTokens
            .Where(t => t.UserId == user.UserId && (t.ExpiresAt < now || (t.RevokedAt != null && t.RevokedAt < now.AddDays(-7))))
            .ToListAsync(ct);
        _context.RefreshTokens.RemoveRange(old);
        var active = await _context.RefreshTokens
            .Where(t => t.UserId == user.UserId && t.RevokedAt == null && t.ExpiresAt >= now)
            .OrderByDescending(t => t.CreatedAt).Skip(MaxActivePerUser - 1).ToListAsync(ct);
        active.ForEach(t => t.RevokedAt = now);

        await _context.SaveChangesAsync(ct);
        return (raw, entity.ExpiresAt);
    }

    /// <summary>Tìm token còn dùng được; sai / hết hạn / đã thu hồi / đổi mật khẩu → null.</summary>
    public async Task<RefreshToken?> FindValidAsync(string raw, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var hash = Hash(raw.Trim());
        var token = await _context.RefreshTokens
            .Include(t => t.User).ThenInclude(u => u.Roles)
            .Include(t => t.User).ThenInclude(u => u.StaffProfile)
            .FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (token == null || token.RevokedAt != null || token.ExpiresAt < DateTime.UtcNow) return null;
        if (!token.User.IsActive || token.PasswordStamp != StampOf(token.User)) return null;
        return token;
    }

    public async Task RevokeAsync(RefreshToken token, CancellationToken ct = default)
    {
        token.RevokedAt = DateTime.UtcNow;
        token.LastUsedAt = token.RevokedAt;
        await _context.SaveChangesAsync(ct);
    }

    public async Task RevokeRawAsync(string raw, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(raw)) return;
        var hash = Hash(raw.Trim());
        var token = await _context.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash && t.RevokedAt == null, ct);
        if (token == null) return;
        await RevokeAsync(token, ct);
    }

    private static string Base64Url(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
