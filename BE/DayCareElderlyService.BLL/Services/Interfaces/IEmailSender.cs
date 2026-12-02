namespace DayCareElderlyService.BLL.Services.Interfaces;

/// <summary>Gửi email (Brevo; chưa cấu hình thì chỉ ghi log). Trả về true nếu gửi được.</summary>
public interface IEmailSender
{
    Task<bool> SendAsync(string toEmail, string toName, string subject, string html, string text, CancellationToken ct = default);
}
