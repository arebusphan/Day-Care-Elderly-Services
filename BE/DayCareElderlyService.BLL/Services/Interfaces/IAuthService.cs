using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.Auth;

namespace DayCareElderlyService.BLL.Services.Interfaces;

public interface IAuthService
{
    Task<ApiResponse<AuthResponseDto>> RegisterAsync(RegisterRequestDto request);
    Task<ApiResponse<AuthResponseDto>> LoginAsync(LoginRequestDto request);
    Task<ApiResponse<AuthResponseDto>> GoogleLoginAsync(GoogleLoginRequestDto request, CancellationToken ct = default);
    GoogleAuthConfigDto GetGoogleAuthConfig();
    Task<ApiResponse<UserDto>> GetCurrentUserAsync(int userId);
    Task<ApiResponse> ChangePasswordAsync(int userId, ChangePasswordDto request);
    Task<ApiResponse<AuthResponseDto>> RefreshAsync(string refreshToken, CancellationToken ct = default);
    Task LogoutAsync(string refreshToken, CancellationToken ct = default);
}
