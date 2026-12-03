using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using DayCareElderlyService.BLL.Services.Interfaces;
using Google.Apis.Auth;
using Microsoft.Extensions.Logging;

namespace DayCareElderlyService.BLL.Services;

/// <summary>
/// Xác thực token Google (ưu tiên ID Token JWT chuẩn của Google Identity Services,
/// hỗ trợ thêm OAuth2 Access Token có kiểm tra audience).
/// </summary>
public class GoogleTokenValidator : IGoogleTokenValidator
{
    private readonly HttpClient _http;
    private readonly ILogger<GoogleTokenValidator> _logger;

    public GoogleTokenValidator(HttpClient http, ILogger<GoogleTokenValidator> logger)
    {
        _http = http;
        _logger = logger;
    }

    public async Task<GoogleUserPayload?> ValidateAsync(
        string? idToken,
        string? accessToken,
        IReadOnlyCollection<string> allowedClientIds,
        CancellationToken ct = default)
    {
        if (allowedClientIds.Count == 0)
            return null;

        if (!string.IsNullOrWhiteSpace(idToken))
        {
            return await ValidateIdTokenAsync(idToken.Trim(), allowedClientIds);
        }

        if (!string.IsNullOrWhiteSpace(accessToken))
        {
            return await ValidateAccessTokenAsync(accessToken.Trim(), allowedClientIds, ct);
        }

        return null;
    }

    private async Task<GoogleUserPayload?> ValidateIdTokenAsync(
        string idToken,
        IReadOnlyCollection<string> allowedClientIds)
    {
        try
        {
            var settings = new GoogleJsonWebSignature.ValidationSettings
            {
                Audience = allowedClientIds
            };
            var payload = await GoogleJsonWebSignature.ValidateAsync(idToken, settings);
            if (string.IsNullOrWhiteSpace(payload.Email))
                return null;

            return new GoogleUserPayload(
                payload.Subject,
                payload.Email,
                payload.EmailVerified,
                payload.Name);
        }
        catch (InvalidJwtException ex)
        {
            _logger.LogWarning(ex, "Google ID Token không hợp lệ.");
            return null;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Lỗi khi xác thực Google ID Token.");
            return null;
        }
    }

    private async Task<GoogleUserPayload?> ValidateAccessTokenAsync(
        string accessToken,
        IReadOnlyCollection<string> allowedClientIds,
        CancellationToken ct)
    {
        try
        {
            var infoRes = await _http.GetAsync(
                $"https://oauth2.googleapis.com/tokeninfo?access_token={Uri.EscapeDataString(accessToken)}",
                ct);
            if (!infoRes.IsSuccessStatusCode)
            {
                _logger.LogWarning("Google tokeninfo trả mã {Status}.", (int)infoRes.StatusCode);
                return null;
            }

            var tokenInfo = await infoRes.Content.ReadFromJsonAsync<GoogleTokenInfoResponse>(cancellationToken: ct);
            if (tokenInfo == null)
                return null;

            var audienceMatched =
                (!string.IsNullOrWhiteSpace(tokenInfo.Aud) && allowedClientIds.Contains(tokenInfo.Aud, StringComparer.Ordinal)) ||
                (!string.IsNullOrWhiteSpace(tokenInfo.Azp) && allowedClientIds.Contains(tokenInfo.Azp, StringComparer.Ordinal));
            if (!audienceMatched)
            {
                _logger.LogWarning("Google access token không khớp ClientId được cấu hình.");
                return null;
            }

            using var userReq = new HttpRequestMessage(HttpMethod.Get, "https://www.googleapis.com/oauth2/v3/userinfo");
            userReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
            var userRes = await _http.SendAsync(userReq, ct);
            if (!userRes.IsSuccessStatusCode)
            {
                var verifiedFromInfo = string.Equals(tokenInfo.EmailVerified, "true", StringComparison.OrdinalIgnoreCase);
                return !string.IsNullOrWhiteSpace(tokenInfo.Email)
                    ? new GoogleUserPayload(tokenInfo.Sub ?? string.Empty, tokenInfo.Email, verifiedFromInfo, null)
                    : null;
            }

            var userInfo = await userRes.Content.ReadFromJsonAsync<GoogleUserInfoResponse>(cancellationToken: ct);
            if (userInfo == null || string.IsNullOrWhiteSpace(userInfo.Email))
                return null;

            return new GoogleUserPayload(
                userInfo.Sub ?? string.Empty,
                userInfo.Email,
                userInfo.EmailVerified,
                userInfo.Name);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Lỗi khi xác thực Google Access Token.");
            return null;
        }
    }

    private sealed class GoogleTokenInfoResponse
    {
        [JsonPropertyName("aud")]
        public string? Aud { get; set; }

        [JsonPropertyName("azp")]
        public string? Azp { get; set; }

        [JsonPropertyName("sub")]
        public string? Sub { get; set; }

        [JsonPropertyName("email")]
        public string? Email { get; set; }

        [JsonPropertyName("email_verified")]
        public string? EmailVerified { get; set; }
    }

    private sealed class GoogleUserInfoResponse
    {
        [JsonPropertyName("sub")]
        public string? Sub { get; set; }

        [JsonPropertyName("email")]
        public string? Email { get; set; }

        [JsonPropertyName("email_verified")]
        public bool EmailVerified { get; set; }

        [JsonPropertyName("name")]
        public string? Name { get; set; }
    }
}
