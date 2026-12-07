export interface UserDto {
  userId: number;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  isActive: boolean;
  position?: string | null;
  qualification?: string | null;
  createdAt?: string;
  updatedAt?: string | null;
  roles: string[];
}

export interface AuthResponseDto {
  token: string;
  tokenType: string;
  expiresAt: string;
  isNewUser?: boolean;
  /** Chỉ có khi đăng nhập có "Ghi nhớ đăng nhập" */
  refreshToken?: string | null;
  refreshTokenExpiresAt?: string | null;
  user: UserDto;
}

export interface GoogleAuthConfigDto {
  enabled: boolean;
  clientId: string;
}

export interface GoogleLoginRequestDto {
  idToken?: string;
  accessToken?: string;
  rememberMe?: boolean;
  deviceName?: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  errors?: string[];
}

export interface LoginRequestDto {
  email: string;
  password: string;
  /** Ghi nhớ đăng nhập 30 ngày trên trình duyệt này */
  rememberMe?: boolean;
  deviceName?: string;
}

export interface RegisterRequestDto {
  fullName: string;
  email: string;
  phoneNumber?: string;
  password: string;
  confirmPassword: string;
}
