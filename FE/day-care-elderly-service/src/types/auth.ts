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
  user: UserDto;
}

export interface GoogleAuthConfigDto {
  enabled: boolean;
  clientId: string;
}

export interface GoogleLoginRequestDto {
  idToken?: string;
  accessToken?: string;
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
}

export interface RegisterRequestDto {
  fullName: string;
  email: string;
  phoneNumber?: string;
  password: string;
  confirmPassword: string;
}
