namespace DayCareElderlyService.BLL.Services.Interfaces;

public sealed record GoogleUserPayload(
    string Subject,
    string Email,
    bool EmailVerified,
    string? Name
);

public interface IGoogleTokenValidator
{
    Task<GoogleUserPayload?> ValidateAsync(
        string? idToken,
        string? accessToken,
        IReadOnlyCollection<string> allowedClientIds,
        CancellationToken ct = default);
}
