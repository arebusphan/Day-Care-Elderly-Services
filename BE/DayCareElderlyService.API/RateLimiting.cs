using System.Globalization;
using System.Security.Claims;
using System.Threading.RateLimiting;
using DayCareElderlyService.BLL.Common;
using Microsoft.AspNetCore.HttpOverrides;

namespace DayCareElderlyService.API;

/// <summary>
/// Giới hạn số request để chống spam và dò mật khẩu. Số liệu nằm ở mục "RateLimit" trong appsettings.json.
/// Đăng nhập/đăng ký/quên mật khẩu: đếm theo IP. Còn lại: theo tài khoản, chưa đăng nhập thì theo IP.
/// </summary>
public static class RateLimiting
{
    private static readonly string[] AuthPaths =
    {
        "/api/auth/login", "/api/auth/google", "/api/auth/register",
        "/api/auth/forgot-password", "/api/auth/reset-password", "/api/auth/change-password",
    };

    public static IServiceCollection AddApiRateLimiting(this IServiceCollection services, IConfiguration config)
    {
        var section = config.GetSection("RateLimit");
        var login = Window(section.GetSection("Login"), 10);
        var general = Window(section.GetSection("General"), 200);

        // Chạy sau proxy (Render…) thì IP thật nằm trong X-Forwarded-For. Chỉ bật khi chắc chắn có proxy,
        // nếu không người gọi có thể tự khai IP giả để né giới hạn.
        if (section.GetValue<bool>("TrustProxy"))
        {
            services.Configure<ForwardedHeadersOptions>(o =>
            {
                o.ForwardedHeaders = ForwardedHeaders.XForwardedFor;
                o.KnownNetworks.Clear();
                o.KnownProxies.Clear();
            });
        }

        services.AddRateLimiter(options =>
        {
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(http =>
            {
                var ip = http.Connection.RemoteIpAddress?.ToString() ?? "unknown";
                var path = http.Request.Path.Value?.TrimEnd('/') ?? "";
                if (HttpMethods.IsPost(http.Request.Method) && AuthPaths.Contains(path, StringComparer.OrdinalIgnoreCase))
                    return RateLimitPartition.GetFixedWindowLimiter("auth:" + ip, _ => login);

                var userId = http.User.FindFirstValue(ClaimTypes.NameIdentifier);
                return RateLimitPartition.GetFixedWindowLimiter(userId is null ? "ip:" + ip : "user:" + userId, _ => general);
            });

            options.OnRejected = async (context, ct) =>
            {
                var response = context.HttpContext.Response;
                response.StatusCode = StatusCodes.Status429TooManyRequests;
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var wait))
                    response.Headers.RetryAfter = ((int)Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
                await response.WriteAsJsonAsync(ApiResponse<object>.Fail(
                    "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.", "TOO_MANY_REQUESTS"), ct);
            };
        });
        return services;
    }

    public static WebApplication UseApiForwardedHeaders(this WebApplication app)
    {
        if (app.Configuration.GetValue<bool>("RateLimit:TrustProxy")) app.UseForwardedHeaders();
        return app;
    }

    private static FixedWindowRateLimiterOptions Window(IConfigurationSection s, int defaultLimit) => new()
    {
        PermitLimit = Math.Max(1, s.GetValue("PermitLimit", defaultLimit)),
        Window = TimeSpan.FromSeconds(Math.Max(1, s.GetValue("WindowSeconds", 60))),
        QueueLimit = 0,
    };
}
