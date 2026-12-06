import React, { createContext, useContext, useEffect, useState } from "react";
import { authService } from "../services/authService";
import { AUTH_KEYS, clearAuth, saveAuth } from "../services/api";

/** Email lần đăng nhập trước (điền sẵn ở form đăng nhập) */
export const LAST_EMAIL_KEY = "auth_last_email";
import type {
  ApiResponse,
  AuthResponseDto,
  GoogleLoginRequestDto,
  LoginRequestDto,
  RegisterRequestDto,
  UserDto,
} from "../types/auth";

export type AuthModalMode = "login" | "register";

interface AuthContextType {
  user: UserDto | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAuthModalOpen: boolean;
  authModalMode: AuthModalMode;
  login: (payload: LoginRequestDto) => Promise<UserDto>;
  register: (payload: RegisterRequestDto) => Promise<UserDto>;
  loginWithGoogle: (payload: GoogleLoginRequestDto) => Promise<{ user: UserDto; isNewUser: boolean }>;
  logout: () => void;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  switchAuthModalMode: (mode: AuthModalMode) => void;
  getDashboardUrl: (userToCheck?: UserDto | null) => string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function getRoleDashboardPath(targetUser?: UserDto | null): string {
  if (!targetUser || !targetUser.roles || targetUser.roles.length === 0) {
    return "/dashboard/family";
  }

  // Normalize case-insensitive check
  const roles = targetUser.roles.map((r) => r.toLowerCase());

  if (roles.includes("admin")) {
    return "/dashboard/admin";
  }
  if (roles.includes("center") || roles.includes("centermanager")) {
    return "/dashboard/center";
  }
  if (roles.includes("staff")) {
    return "/dashboard/staff";
  }
  return "/dashboard/family";
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("auth_token"));
  const [user, setUser] = useState<UserDto | null>(() => {
    const saved = localStorage.getItem("auth_user");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>("login");

  // Verify session on mount if token exists
  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem("auth_token");
      if (storedToken) {
        try {
          const res = await authService.getCurrentUser();
          if (res.success && res.data) {
            setUser(res.data);
            localStorage.setItem("auth_user", JSON.stringify(res.data));
          }
        } catch (err) {
          console.warn("Session check failed, clearing token", err);
          logout();
        }
      }
      setIsLoading(false);
    };

    initAuth();

    const handleExternalLogout = () => {
      setToken(null);
      setUser(null);
    };
    // Phiên được làm mới tự động bằng refresh token (Ghi nhớ đăng nhập)
    const handleRefreshed = (e: Event) => {
      const data = (e as CustomEvent<AuthResponseDto>).detail;
      if (data?.token) setToken(data.token);
      if (data?.user) setUser(data.user);
    };

    window.addEventListener("auth:logout", handleExternalLogout);
    window.addEventListener("auth:refreshed", handleRefreshed);
    return () => {
      window.removeEventListener("auth:logout", handleExternalLogout);
      window.removeEventListener("auth:refreshed", handleRefreshed);
    };
  }, []);

  const openAuthModal = (mode: AuthModalMode = "login") => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
  };

  const switchAuthModalMode = (mode: AuthModalMode) => {
    setAuthModalMode(mode);
  };

  const persistAuthResponse = (
    res: ApiResponse<AuthResponseDto>,
    fallbackError: string
  ): { user: UserDto; isNewUser: boolean } => {
    if (!res.success || !res.data) {
      throw new Error(res.message || fallbackError);
    }

    const { token: receivedToken, user: receivedUser, isNewUser } = res.data;
    setToken(receivedToken);
    setUser(receivedUser);
    // Đăng nhập lại không ghi nhớ thì bỏ refresh token cũ của trình duyệt này
    if (!res.data.refreshToken) localStorage.removeItem(AUTH_KEYS.refresh);
    saveAuth(res.data);
    localStorage.setItem(LAST_EMAIL_KEY, receivedUser.email);
    closeAuthModal();

    return { user: receivedUser, isNewUser: Boolean(isNewUser) };
  };

  const login = async (payload: LoginRequestDto): Promise<UserDto> => {
    const res = await authService.login(payload);
    return persistAuthResponse(res, "Đăng nhập thất bại. Vui lòng thử lại.").user;
  };

  const register = async (payload: RegisterRequestDto): Promise<UserDto> => {
    const res = await authService.register(payload);
    return persistAuthResponse(res, "Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.").user;
  };

  const loginWithGoogle = async (
    payload: GoogleLoginRequestDto
  ): Promise<{ user: UserDto; isNewUser: boolean }> => {
    const res = await authService.googleLogin(payload);
    return persistAuthResponse(res, "Đăng nhập bằng Google thất bại. Vui lòng thử lại.");
  };

  const logout = () => {
    const refreshToken = localStorage.getItem(AUTH_KEYS.refresh);
    if (refreshToken) void authService.revokeRefreshToken(refreshToken);
    clearAuth();
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        isAuthModalOpen,
        authModalMode,
        login,
        register,
        loginWithGoogle,
        logout,
        openAuthModal,
        closeAuthModal,
        switchAuthModalMode,
        getDashboardUrl: (target) => getRoleDashboardPath(target !== undefined ? target : user),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
