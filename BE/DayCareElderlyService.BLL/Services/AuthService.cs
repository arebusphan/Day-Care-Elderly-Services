using System.Security.Cryptography;
using DayCareElderlyService.BLL.Common;
using DayCareElderlyService.BLL.DTOs.Auth;
using DayCareElderlyService.BLL.Security;
using DayCareElderlyService.BLL.Services.Interfaces;
using DayCareElderlyService.DAL.Repositories.Interfaces;
using DayCareElderlyService.Models.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace DayCareElderlyService.BLL.Services;

public class AuthService : IAuthService
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly IPasswordHasher _passwordHasher;
    private readonly ITokenService _tokenService;
    private readonly IGoogleTokenValidator _googleValidator;
    private readonly IConfiguration _configuration;
    private readonly RefreshTokenStore _refreshTokens;

    public AuthService(
        IUnitOfWork unitOfWork,
        IPasswordHasher passwordHasher,
        ITokenService tokenService,
        IGoogleTokenValidator googleValidator,
        IConfiguration configuration,
        RefreshTokenStore refreshTokens)
    {
        _unitOfWork = unitOfWork;
        _passwordHasher = passwordHasher;
        _tokenService = tokenService;
        _googleValidator = googleValidator;
        _configuration = configuration;
        _refreshTokens = refreshTokens;
    }

    public GoogleAuthConfigDto GetGoogleAuthConfig()
    {
        var clientIds = GetConfiguredGoogleClientIds();
        return new GoogleAuthConfigDto
        {
            Enabled = clientIds.Count > 0,
            ClientId = clientIds.FirstOrDefault() ?? string.Empty
        };
    }

    public async Task<ApiResponse<AuthResponseDto>> RegisterAsync(RegisterRequestDto request)
    {
        var email = request.Email.Trim().ToLowerInvariant();

        if (await _unitOfWork.Users.EmailExistsAsync(email))
        {
            return ApiResponse<AuthResponseDto>.Fail("Email đã được đăng ký trong hệ thống.");
        }

        var defaultRole = await EnsureFamilyMemberRoleAsync();

        var user = new User
        {
            Email = email,
            PasswordHash = _passwordHasher.HashPassword(request.Password),
            FullName = request.FullName.Trim(),
            PhoneNumber = request.PhoneNumber?.Trim(),
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            Roles = new List<Role> { defaultRole }
        };

        await _unitOfWork.Users.AddAsync(user);
        await _unitOfWork.SaveChangesAsync();

        return CreateAuthResponse(user, "Đăng ký tài khoản thành công.", isNewUser: true);
    }

    public async Task<ApiResponse<AuthResponseDto>> LoginAsync(LoginRequestDto request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await _unitOfWork.Users.GetByEmailWithRolesAsync(email);

        if (user == null || !_passwordHasher.VerifyPassword(user.PasswordHash, request.Password))
        {
            return ApiResponse<AuthResponseDto>.Fail("Email hoặc mật khẩu không chính xác.");
        }

        if (!user.IsActive)
        {
            return ApiResponse<AuthResponseDto>.Fail("Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
        }

        return await WithRefreshAsync(CreateAuthResponse(user, "Đăng nhập thành công."), user, request.RememberMe, request.DeviceName);
    }

    public async Task<ApiResponse<AuthResponseDto>> GoogleLoginAsync(GoogleLoginRequestDto request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.IdToken) && string.IsNullOrWhiteSpace(request.AccessToken))
        {
            return ApiResponse<AuthResponseDto>.Fail("Thiếu mã xác thực từ Google.");
        }

        var allowedClientIds = GetConfiguredGoogleClientIds();
        if (allowedClientIds.Count == 0)
        {
            return ApiResponse<AuthResponseDto>.Fail(
                "Đăng nhập bằng Google chưa được cấu hình trên máy chủ (thiếu Google:ClientId).");
        }

        var payload = await _googleValidator.ValidateAsync(request.IdToken, request.AccessToken, allowedClientIds, ct);
        if (payload == null)
        {
            return ApiResponse<AuthResponseDto>.Fail("Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.");
        }

        if (!payload.EmailVerified)
        {
            return ApiResponse<AuthResponseDto>.Fail("Tài khoản Gmail của bạn chưa được Google xác minh email.");
        }

        var email = payload.Email.Trim().ToLowerInvariant();
        var existingUser = await _unitOfWork.Users.GetByEmailWithRolesAsync(email);

        if (existingUser != null)
        {
            if (!existingUser.IsActive)
            {
                return ApiResponse<AuthResponseDto>.Fail("Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
            }

            if (string.IsNullOrWhiteSpace(existingUser.FullName) && !string.IsNullOrWhiteSpace(payload.Name))
            {
                existingUser.FullName = NormalizeFullName(payload.Name, email);
                existingUser.UpdatedAt = DateTime.UtcNow;
                _unitOfWork.Users.Update(existingUser);
                await _unitOfWork.SaveChangesAsync();
            }

            return await WithRefreshAsync(CreateAuthResponse(existingUser, "Đăng nhập bằng Google thành công.", isNewUser: false), existingUser, request.RememberMe, request.DeviceName);
        }

        var defaultRole = await EnsureFamilyMemberRoleAsync();
        // Tài khoản tạo qua Google dùng mật khẩu ngẫu nhiên 256-bit (không đoán được); user có thể đặt mật khẩu qua Quên mật khẩu nếu muốn.
        var randomSecret = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));

        var newUser = new User
        {
            Email = email,
            PasswordHash = _passwordHasher.HashPassword(randomSecret),
            FullName = NormalizeFullName(payload.Name, email),
            PhoneNumber = null,
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            Roles = new List<Role> { defaultRole }
        };

        try
        {
            await _unitOfWork.Users.AddAsync(newUser);
            await _unitOfWork.SaveChangesAsync();
            return await WithRefreshAsync(CreateAuthResponse(newUser, "Tạo tài khoản và đăng nhập bằng Google thành công.", isNewUser: true), newUser, request.RememberMe, request.DeviceName);
        }
        catch (DbUpdateException)
        {
            // Trường hợp bấm đăng nhập Google 2 lần liên tiếp cùng lúc cho email mới
            var racedUser = await _unitOfWork.Users.GetByEmailWithRolesAsync(email);
            if (racedUser != null)
            {
                if (!racedUser.IsActive)
                {
                    return ApiResponse<AuthResponseDto>.Fail("Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.");
                }

                return await WithRefreshAsync(CreateAuthResponse(racedUser, "Đăng nhập bằng Google thành công.", isNewUser: false), racedUser, request.RememberMe, request.DeviceName);
            }

            throw;
        }
    }

    public async Task<ApiResponse<UserDto>> GetCurrentUserAsync(int userId)
    {
        var user = await _unitOfWork.Users.GetByIdWithRolesAsync(userId);
        if (user == null)
        {
            return ApiResponse<UserDto>.Fail("Không tìm thấy thông tin người dùng.");
        }

        return ApiResponse<UserDto>.Ok(MapToUserDto(user));
    }

    public async Task<ApiResponse> ChangePasswordAsync(int userId, ChangePasswordDto request)
    {
        var user = await _unitOfWork.Users.GetByIdAsync(userId);
        if (user == null)
        {
            return ApiResponse.Fail("Không tìm thấy người dùng.");
        }

        if (!_passwordHasher.VerifyPassword(user.PasswordHash, request.CurrentPassword))
        {
            return ApiResponse.Fail("Mật khẩu hiện tại không chính xác.");
        }

        user.PasswordHash = _passwordHasher.HashPassword(request.NewPassword);
        user.UpdatedAt = DateTime.UtcNow;

        _unitOfWork.Users.Update(user);
        await _unitOfWork.SaveChangesAsync();

        return ApiResponse.Ok("Đổi mật khẩu thành công.");
    }

    /// <summary>Đổi refresh token (còn hạn, chưa thu hồi, tài khoản còn hoạt động, chưa đổi mật khẩu) lấy access token + refresh token mới.</summary>
    public async Task<ApiResponse<AuthResponseDto>> RefreshAsync(string refreshToken, CancellationToken ct = default)
    {
        var token = await _refreshTokens.FindValidAsync(refreshToken, ct);
        if (token == null)
        {
            return ApiResponse<AuthResponseDto>.Fail("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }

        var user = token.User;
        await _refreshTokens.RevokeAsync(token, ct);
        return await WithRefreshAsync(CreateAuthResponse(user, "Đã làm mới phiên đăng nhập."), user, true, token.DeviceName);
    }

    /// <summary>Đăng xuất: thu hồi refresh token của thiết bị này.</summary>
    public Task LogoutAsync(string refreshToken, CancellationToken ct = default) => _refreshTokens.RevokeRawAsync(refreshToken, ct);

    private async Task<ApiResponse<AuthResponseDto>> WithRefreshAsync(ApiResponse<AuthResponseDto> response, User user, bool rememberMe, string? deviceName)
    {
        if (!rememberMe || response.Data == null) return response;
        var (token, expiresAt) = await _refreshTokens.IssueAsync(user, deviceName);
        response.Data.RefreshToken = token;
        response.Data.RefreshTokenExpiresAt = expiresAt;
        return response;
    }

    private List<string> GetConfiguredGoogleClientIds()
    {
        var raw = _configuration["Google:ClientId"] ?? string.Empty;
        var extra = _configuration.GetSection("Google:ClientIds").Get<string[]>() ?? Array.Empty<string>();
        return raw
            .Split(new[] { ',', ';', ' ' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Concat(extra.Select(x => x?.Trim() ?? string.Empty))
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Distinct(StringComparer.Ordinal)
            .ToList();
    }

    private async Task<Role> EnsureFamilyMemberRoleAsync()
    {
        var defaultRole = await _unitOfWork.Roles.GetByNameAsync("FamilyMember");
        if (defaultRole != null)
            return defaultRole;

        defaultRole = new Role
        {
            RoleName = "FamilyMember",
            Description = "Thành viên gia đình của người cao tuổi"
        };
        await _unitOfWork.Roles.AddAsync(defaultRole);
        await _unitOfWork.SaveChangesAsync();
        return defaultRole;
    }

    private ApiResponse<AuthResponseDto> CreateAuthResponse(User user, string message, bool isNewUser = false)
    {
        var (token, expiresAt) = _tokenService.GenerateToken(user);
        return ApiResponse<AuthResponseDto>.Ok(new AuthResponseDto
        {
            Token = token,
            TokenType = "Bearer",
            ExpiresAt = expiresAt,
            IsNewUser = isNewUser,
            User = MapToUserDto(user)
        }, message);
    }

    private static string NormalizeFullName(string? name, string fallbackEmail)
    {
        var raw = string.IsNullOrWhiteSpace(name) ? fallbackEmail.Split('@')[0] : name.Trim();
        return raw.Length > 150 ? raw[..150] : raw;
    }

    private static UserDto MapToUserDto(User user)
    {
        return new UserDto
        {
            UserId = user.UserId,
            Email = user.Email,
            FullName = user.FullName,
            PhoneNumber = user.PhoneNumber,
            IsActive = user.IsActive,
            Position = user.StaffProfile?.Position,
            Qualification = user.StaffProfile?.Qualification,
            CreatedAt = user.CreatedAt,
            UpdatedAt = user.UpdatedAt,
            Roles = user.Roles?.Select(r => r.RoleName).ToList() ?? new List<string>()
        };
    }
}
