using System.Net;
using System.Net.Http.Json;
using System.Net.Mail;
using System.Text;
using DayCareElderlyService.BLL.Services.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// Gửi email qua Gmail / SMTP chuẩn (mặc định smtp.gmail.com:587 STARTTLS).
/// Lưu ý khi deploy: một số host miễn phí (vd: Render free) chặn cổng SMTP ra ngoài,
/// khi đó nên cấu hình thêm hoặc chuyển sang Email:BrevoApiKey (HTTPS 443).
/// </summary>
public class SmtpEmailSender : IEmailSender
{
    private readonly ILogger<SmtpEmailSender> _logger;
    private readonly string _host;
    private readonly int _port;
    private readonly bool _enableSsl;
    private readonly string _username;
    private readonly string _password;
    private readonly string _senderEmail;
    private readonly string _senderName;

    public SmtpEmailSender(IConfiguration config, ILogger<SmtpEmailSender> logger)
    {
        _logger = logger;
        _host = string.IsNullOrWhiteSpace(config["Email:SmtpHost"])
            ? "smtp.gmail.com"
            : config["Email:SmtpHost"]!.Trim();
        _port = int.TryParse(config["Email:SmtpPort"], out var parsedPort) && parsedPort > 0
            ? parsedPort
            : 587;
        _enableSsl = !bool.TryParse(config["Email:SmtpEnableSsl"], out var ssl) || ssl;

        _username = (config["Email:SmtpUsername"] ?? config["Email:SenderEmail"] ?? string.Empty).Trim();
        var rawPassword = config["Email:SmtpPassword"] ?? string.Empty;
        // Google hiển thị App Password dạng 4 cụm cách nhau dấu cách ("abcd efgh ijkl mnop")
        _password = _host.Contains("gmail", StringComparison.OrdinalIgnoreCase)
            ? rawPassword.Replace(" ", string.Empty).Trim()
            : rawPassword;

        _senderEmail = string.IsNullOrWhiteSpace(config["Email:SenderEmail"])
            ? _username
            : config["Email:SenderEmail"]!.Trim();
        _senderName = string.IsNullOrWhiteSpace(config["Email:SenderName"])
            ? "Day Care Elderly"
            : config["Email:SenderName"]!.Trim();
    }

    public async Task<bool> SendAsync(
        string toEmail,
        string toName,
        string subject,
        string html,
        string text,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(_senderEmail) || string.IsNullOrWhiteSpace(_password))
        {
            _logger.LogWarning("Chưa cấu hình đầy đủ Email:SmtpUsername / Email:SmtpPassword.");
            return false;
        }

        using var client = new SmtpClient(_host, _port)
        {
            EnableSsl = _enableSsl,
            UseDefaultCredentials = false,
            Credentials = new NetworkCredential(_username, _password),
            DeliveryMethod = SmtpDeliveryMethod.Network,
            Timeout = 10000
        };

        using var message = new MailMessage
        {
            From = new MailAddress(_senderEmail, _senderName, Encoding.UTF8),
            Subject = subject,
            SubjectEncoding = Encoding.UTF8,
            BodyEncoding = Encoding.UTF8,
            Body = text
        };
        message.To.Add(new MailAddress(toEmail, string.IsNullOrWhiteSpace(toName) ? toEmail : toName, Encoding.UTF8));

        if (!string.IsNullOrWhiteSpace(html))
        {
            message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(text, Encoding.UTF8, "text/plain"));
            message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(html, Encoding.UTF8, "text/html"));
        }

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(10));

        try
        {
            await client.SendMailAsync(message, timeoutCts.Token);
            _logger.LogInformation("Đã gửi email qua SMTP ({Host}) tới {Email}.", _host, toEmail);
            return true;
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            client.SendAsyncCancel();
            _logger.LogWarning("Hết thời gian kết nối SMTP ({Host}:{Port}) tới {Email} (nhiều khả năng host deploy đang chặn cổng SMTP).", _host, _port, toEmail);
            return false;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Không gửi được email qua SMTP ({Host}:{Port}) tới {Email}: {Message}",
                _host, _port, toEmail, ex.Message);
            return false;
        }
    }
}

/// <summary>
/// Gửi email qua API web của Brevo (https://api.brevo.com/v3/smtp/email).
/// Dùng cổng HTTPS 443 nên chạy ổn định trên Render free tier (nơi cổng SMTP bị chặn).
/// </summary>
public class BrevoEmailSender : IEmailSender
{
    private readonly HttpClient _http;
    private readonly ILogger<BrevoEmailSender> _logger;
    private readonly string _apiKey;
    private readonly string _senderEmail;
    private readonly string _senderName;

    public BrevoEmailSender(HttpClient http, IConfiguration config, ILogger<BrevoEmailSender> logger)
    {
        _http = http;
        _logger = logger;
        _apiKey = (config["Email:BrevoApiKey"] ?? string.Empty).Trim();
        _senderEmail = !string.IsNullOrWhiteSpace(config["Email:SenderEmail"])
            ? config["Email:SenderEmail"]!.Trim()
            : (config["Email:SmtpUsername"] ?? string.Empty).Trim();
        _senderName = string.IsNullOrWhiteSpace(config["Email:SenderName"]) ? "Day Care Elderly" : config["Email:SenderName"]!.Trim();
        _http.BaseAddress ??= new Uri("https://api.brevo.com/");
        _http.Timeout = TimeSpan.FromSeconds(12);
        _http.DefaultRequestHeaders.Remove("api-key");
        if (!string.IsNullOrWhiteSpace(_apiKey))
            _http.DefaultRequestHeaders.Add("api-key", _apiKey);
        _http.DefaultRequestHeaders.Accept.ParseAdd("application/json");
    }

    public async Task<bool> SendAsync(string toEmail, string toName, string subject, string html, string text, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(_apiKey) || string.IsNullOrWhiteSpace(_senderEmail))
        {
            _logger.LogWarning("Chưa cấu hình đầy đủ Email:BrevoApiKey hoặc Email:SenderEmail.");
            return false;
        }

        try
        {
            var res = await _http.PostAsJsonAsync("v3/smtp/email", new
            {
                sender = new { name = _senderName, email = _senderEmail },
                to = new[] { new { email = toEmail, name = string.IsNullOrWhiteSpace(toName) ? toEmail : toName } },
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
            _logger.LogWarning(ex, "Không gửi được email qua Brevo tới {Email}", toEmail);
            return false;
        }
    }
}

/// <summary>
/// Tự động thử lần lượt các kênh gửi mail đã cấu hình (vd: ưu tiên Brevo HTTPS trên Render, hoặc Gmail SMTP, rồi fallback).
/// </summary>
public class FallbackEmailSender : IEmailSender
{
    private readonly IReadOnlyList<IEmailSender> _senders;

    public FallbackEmailSender(IReadOnlyList<IEmailSender> senders)
    {
        _senders = senders;
    }

    public async Task<bool> SendAsync(string toEmail, string toName, string subject, string html, string text, CancellationToken ct = default)
    {
        foreach (var sender in _senders)
        {
            if (await sender.SendAsync(toEmail, toName, subject, html, text, ct))
                return true;
        }

        return false;
    }
}

/// <summary>
/// Chưa cấu hình Gmail SMTP hoặc Brevo: không gửi thật. Ở môi trường Development in nội dung (kèm mã) ra log để test;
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
            _logger.LogWarning(
                "[EMAIL DEV LOG – chưa cấu hình Email:SmtpPassword / Email:BrevoApiKey] Tới: {Email} | {Subject}\n{Text}",
                toEmail, subject, text);
        else
            _logger.LogWarning(
                "Chưa cấu hình Email (BrevoApiKey hoặc Gmail SMTP) — không gửi được email \"{Subject}\" tới {Email}.",
                subject, toEmail);
        return Task.FromResult(_showContent);
    }
}
