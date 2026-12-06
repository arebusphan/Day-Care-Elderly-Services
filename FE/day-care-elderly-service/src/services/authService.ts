import api from "./api";
import type {
  ApiResponse,
  AuthResponseDto,
  GoogleAuthConfigDto,
  GoogleLoginRequestDto,
  LoginRequestDto,
  RegisterRequestDto,
  UserDto,
} from "../types/auth";

export const authService = {
  async login(payload: LoginRequestDto): Promise<ApiResponse<AuthResponseDto>> {
    const response = await api.post<ApiResponse<AuthResponseDto>>("/api/Auth/login", payload);
    return response.data;
  },

  async register(payload: RegisterRequestDto): Promise<ApiResponse<AuthResponseDto>> {
    const response = await api.post<ApiResponse<AuthResponseDto>>("/api/Auth/register", payload);
    return response.data;
  },

  async getGoogleConfig(): Promise<ApiResponse<GoogleAuthConfigDto>> {
    const response = await api.get<ApiResponse<GoogleAuthConfigDto>>("/api/Auth/google-config");
    return response.data;
  },

  async googleLogin(payload: GoogleLoginRequestDto): Promise<ApiResponse<AuthResponseDto>> {
    const response = await api.post<ApiResponse<AuthResponseDto>>("/api/Auth/google", payload);
    return response.data;
  },

  async getCurrentUser(): Promise<ApiResponse<UserDto>> {
    const response = await api.get<ApiResponse<UserDto>>("/api/Auth/me");
    return response.data;
  },

  /** Quên mật khẩu bước 1: gửi mã 6 số tới email (luôn trả cùng một câu) */
  async forgotPassword(email: string): Promise<ApiResponse<null>> {
    const response = await api.post<ApiResponse<null>>("/api/auth/forgot-password", { email });
    return response.data;
  },

  /** Quên mật khẩu bước 2: mã + mật khẩu mới */
  async resetPassword(payload: { email: string; code: string; newPassword: string; confirmNewPassword: string }): Promise<ApiResponse<null>> {
    const response = await api.post<ApiResponse<null>>("/api/auth/reset-password", payload);
    return response.data;
  },

  /** Đăng xuất: thu hồi refresh token của trình duyệt này (lỗi mạng thì bỏ qua) */
  async revokeRefreshToken(refreshToken: string): Promise<void> {
    await api.post("/api/auth/logout", { refreshToken }).catch(() => undefined);
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmNewPassword: string;
  }): Promise<ApiResponse<null>> {
    const response = await api.post<ApiResponse<null>>("/api/Auth/change-password", payload);
    return response.data;
  },
};
