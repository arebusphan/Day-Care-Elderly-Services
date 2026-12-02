using System.Net.Http.Json;
using DayCareElderlyService.BLL.Services.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// Gửi email qua API web của Brevo (https://api.brevo.com/v3/smtp/email).
/// Dùng API web thay cho SMTP vì gói miễn phí của Render có thể chặn cổng SMTP.
/// Cấu hình: Email:BrevoApiKey, Email:SenderEmail (đã xác minh trên Brevo), Email:SenderName.
/// </summary>
public class BrevoEmailSender : IEmailSender
{
    private readonly HttpClient _http;
    private readonly ILogger<BrevoEmailSender> _logger;
    private readonly string _senderEmail;
    private readonly string _senderName;

    public BrevoEmailSender(HttpClient http, IConfiguration config, ILogger<BrevoEmailSender> logger)
    {
        _http = http;
        _logger = logger;
        _senderEmail = config["Email:SenderEmail"] ?? string.Empty;
        _senderName = string.IsNullOrWhiteSpace(config["Email:SenderName"]) ? "Day Care Elderly" : config["Email:SenderName"]!;
        _http.BaseAddress ??= new Uri("https://api.brevo.com/");
        _http.DefaultRequestHeaders.Remove("api-key");
        _http.DefaultRequestHeaders.Add("api-key", config["Email:BrevoApiKey"] ?? string.Empty);
        _http.DefaultRequestHeaders.Accept.ParseAdd("application/json");
    }

    public async Task<bool> SendAsync(string toEmail, string toName, string subject, string html, string text, CancellationToken ct = default)
    {
        try
        {
            var res = await _http.PostAsJsonAsync("v3/smtp/email", new
            {
                sender = new { name = _senderName, email = _senderEmail },
                to = new[] { new { email = toEmail, name = toName } },
                subject,
                htmlContent = html,
                textContent = text,
            }, ct);
            if (res.IsSuccessStatusCode) return true;
            _logger.LogWarning("Brevo trả {Status} khi gửi email tới {Email}: {Body}",
                (int)res.StatusCode, toEmail, await res.Content.ReadAsStringAsync(ct));
            return false;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Không gửi được email tới {Email}", toEmail);
            return false;
        }
    }
}

/// <summary>
/// Chưa cấu hình Brevo: không gửi thật. Ở môi trường Development in nội dung (kèm mã) ra log để test;
/// ở Production chỉ ghi cảnh báo, không bao giờ in mã.
/// </summary>
public class LoggingEmailSender : IEmailSender
{
    private readonly ILogger<LoggingEmailSender> _logger;
    private readonly bool _showContent;

    public LoggingEmailSender(ILogger<LoggingEmailSender> logger, bool showContent)
    {
        _logger = logger;
        _showContent = showContent;
    }

    public Task<bool> SendAsync(string toEmail, string toName, string subject, string html, string text, CancellationToken ct = default)
    {
        if (_showContent)
            _logger.LogWarning("[EMAIL – chưa cấu hình Brevo, chỉ in ra log] Tới: {Email} | {Subject}\n{Text}", toEmail, subject, text);
        else
            _logger.LogWarning("Chưa cấu hình Email:BrevoApiKey — không gửi được email \"{Subject}\" tới {Email}.", subject, toEmail);
        return Task.FromResult(_showContent);
    }
}
