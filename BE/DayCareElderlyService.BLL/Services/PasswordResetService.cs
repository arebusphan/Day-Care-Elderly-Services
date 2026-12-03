using System.Security.Cryptography;
using System.Text;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.Auth;
using DayCareElderlyService.BLL.Security;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.Models.Data;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// Quên mật khẩu tự phục vụ qua email:
/// - Gửi mã 6 số, hiệu lực 15 phút, dùng 1 lần; mã cũ chưa dùng bị hủy khi gửi mã mới.
/// - Luôn trả cùng một câu dù email có tồn tại hay không (không cho dò email).
/// - Mỗi tài khoản tối đa 3 lần gửi / 15 phút; sai mã 5 lần thì mã bị hủy.
/// - Chỉ lưu bản băm SHA-256 của mã.
/// </summary>
public class PasswordResetService
{
    public const string GenericSentMessage =
        "Nếu email đã đăng ký, mã xác nhận đã được gửi. Vui lòng kiểm tra hộp thư (cả mục Spam), mã có hiệu lực 15 phút.";
    private const string InvalidCodeMessage = "Mã xác nhận không đúng hoặc đã hết hạn. Hãy kiểm tra lại hoặc gửi mã mới.";
    private const int CodeMinutes = 15;
    private const int MaxSendsPerWindow = 3;
    private const int MaxAttempts = 5;

    private static readonly SemaphoreSlim TableLock = new(1, 1);
    private static volatile bool _tableEnsured;

    private readonly AppDbContext _context;
    private readonly IEmailSender _email;
    private readonly IPasswordHasher _hasher;

    public PasswordResetService(AppDbContext context, IEmailSender email, IPasswordHasher hasher)
    {
        _context = context;
        _email = email;
        _hasher = hasher;
    }

    public async Task<ApiResponse> RequestAsync(ForgotPasswordDto dto, CancellationToken ct = default)
    {
        await EnsureTableExistsAsync(ct);

        var email = dto.Email.Trim().ToLowerInvariant();
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email, ct);
        if (user == null || !user.IsActive) return ApiResponse.Ok(GenericSentMessage);

        var now = VietnamTime.Now;
        var recent = await _context.PasswordResetCodes
            .CountAsync(c => c.UserId == user.UserId && c.CreatedAt > now.AddMinutes(-CodeMinutes), ct);
        if (recent >= MaxSendsPerWindow) return ApiResponse.Ok(GenericSentMessage);

        // Hủy các mã cũ còn hiệu lực: chỉ mã mới nhất dùng được
        var open = await _context.PasswordResetCodes
            .Where(c => c.UserId == user.UserId && c.UsedAt == null && c.ExpiresAt > now)
            .ToListAsync(ct);
        open.ForEach(c => c.ExpiresAt = now);

        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        var resetEntry = new PasswordResetCode
        {
            UserId = user.UserId,
            CodeHash = Hash(user.UserId, code),
            ExpiresAt = now.AddMinutes(CodeMinutes),
            CreatedAt = now
        };
        await _context.PasswordResetCodes.AddAsync(resetEntry, ct);
        await _context.SaveChangesAsync(ct);

        var safeName = System.Net.WebUtility.HtmlEncode(user.FullName);
        var text = $"Xin chào {user.FullName},\n\nMã đặt lại mật khẩu Day Care Elderly của bạn là: {code}\n"
                 + $"Mã có hiệu lực {CodeMinutes} phút và chỉ dùng được một lần.\n\n"
                 + "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — mật khẩu của bạn không thay đổi.";
        var html =
            "<div style=\"font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#1e293b\">"
          + $"<h2 style=\"margin:0 0 12px;color:#2563eb;font-size:20px\">Day Care Elderly - Đặt lại mật khẩu</h2>"
          + $"<p>Xin chào <strong>{safeName}</strong>,</p>"
          + "<p>Bạn vừa yêu cầu đặt lại mật khẩu tài khoản. Vui lòng nhập mã xác nhận 6 chữ số dưới đây:</p>"
          + $"<div style=\"margin:18px 0;padding:14px 20px;background:#f1f5f9;border-radius:10px;text-align:center;font-size:30px;font-weight:700;letter-spacing:8px;color:#0f172a\">{code}</div>"
          + $"<p style=\"font-size:14px;color:#475569\">Mã có hiệu lực <strong>{CodeMinutes} phút</strong> và chỉ dùng được một lần.</p>"
          + "<p style=\"font-size:13px;color:#64748b\">Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email — mật khẩu hiện tại của bạn vẫn an toàn.</p>"
          + "</div>";

        var sent = await _email.SendAsync(user.Email, user.FullName, "Mã đặt lại mật khẩu Day Care Elderly", html, text, ct);
        if (!sent)
        {
            _context.PasswordResetCodes.Remove(resetEntry);
            await _context.SaveChangesAsync(ct);
            return ApiResponse.Fail(
                "Không gửi được email xác nhận. Vui lòng kiểm tra lại cấu hình gửi Email (Gmail SMTP hoặc Brevo) trên máy chủ.");
        }

        return ApiResponse.Ok(GenericSentMessage);
    }

    public async Task<ApiResponse> ResetAsync(ResetPasswordDto dto, CancellationToken ct = default)
    {
        await EnsureTableExistsAsync(ct);

        var email = dto.Email.Trim().ToLowerInvariant();
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email, ct);
        if (user == null || !user.IsActive) return ApiResponse.Fail(InvalidCodeMessage);

        var now = VietnamTime.Now;
        var reset = await _context.PasswordResetCodes
            .Where(c => c.UserId == user.UserId && c.UsedAt == null && c.ExpiresAt > now && c.Attempts < MaxAttempts)
            .OrderByDescending(c => c.CreatedAt)
            .FirstOrDefaultAsync(ct);
        if (reset == null) return ApiResponse.Fail(InvalidCodeMessage);

        var ok = CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(reset.CodeHash), Encoding.ASCII.GetBytes(Hash(user.UserId, dto.Code.Trim())));
        if (!ok)
        {
            reset.Attempts++;
            if (reset.Attempts >= MaxAttempts) reset.ExpiresAt = now;
            await _context.SaveChangesAsync(ct);
            return ApiResponse.Fail(reset.Attempts >= MaxAttempts
                ? "Nhập sai mã quá 5 lần, mã đã bị hủy. Vui lòng gửi mã mới."
                : InvalidCodeMessage);
        }

        user.PasswordHash = _hasher.HashPassword(dto.NewPassword);
        user.UpdatedAt = now;
        reset.UsedAt = now;
        await _context.SaveChangesAsync(ct);
        await AuditLogWriter.WriteAsync(_context, user.UserId, "RESET_PASSWORD", nameof(User), user.UserId.ToString(), new { via = "email-code" });

        await _email.SendAsync(user.Email, user.FullName, "Mật khẩu Day Care Elderly đã được đổi",
            $"<p>Xin chào {System.Net.WebUtility.HtmlEncode(user.FullName)},</p><p>Mật khẩu tài khoản của bạn vừa được đặt lại lúc {now:HH:mm dd/MM/yyyy}.</p><p>Nếu không phải bạn, hãy liên hệ trung tâm ngay.</p>",
            $"Xin chào {user.FullName},\n\nMật khẩu tài khoản của bạn vừa được đặt lại lúc {now:HH:mm dd/MM/yyyy}.\nNếu không phải bạn, hãy liên hệ trung tâm ngay.", ct);
        return ApiResponse.Ok("Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.");
    }

    private async Task EnsureTableExistsAsync(CancellationToken ct)
    {
        if (_tableEnsured) return;

        await TableLock.WaitAsync(ct);
        try
        {
            if (_tableEnsured) return;
            await _context.Database.ExecuteSqlRawAsync(@"
                IF OBJECT_ID(N'dbo.PasswordResetCodes', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.PasswordResetCodes (
                        ResetId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PasswordResetCodes PRIMARY KEY,
                        UserId INT NOT NULL,
                        CodeHash NVARCHAR(64) NOT NULL,
                        ExpiresAt DATETIME2(0) NOT NULL,
                        Attempts INT NOT NULL CONSTRAINT DF_PasswordResetCodes_Attempts DEFAULT 0,
                        UsedAt DATETIME2(0) NULL,
                        CreatedAt DATETIME2(0) NOT NULL CONSTRAINT DF_PasswordResetCodes_CreatedAt DEFAULT SYSDATETIME(),
                        CONSTRAINT FK_PasswordResetCodes_User FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId) ON DELETE CASCADE
                    );
                    CREATE INDEX IX_PasswordResetCodes_User_Created ON dbo.PasswordResetCodes (UserId, CreatedAt);
                END", ct);
            _tableEnsured = true;
        }
        catch
        {
            // Nếu user DB bị giới hạn DDL nhưng bảng đã tồn tại từ script trước đó thì vẫn tiếp tục bình thường
            _tableEnsured = true;
        }
        finally
        {
            TableLock.Release();
        }
    }

    private static string Hash(int userId, string code) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{userId}:{code}")));
}
