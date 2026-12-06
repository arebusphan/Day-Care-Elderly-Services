import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { setRefreshHandler, setToken, setTokenExpiry, setUnauthorizedHandler, tokenRestored } from "./api";
import { API_URL } from "./config";
import { authApi } from "./services";
import { storage } from "./storage";
import type { AuthResult, User } from "./types";

const TOKEN_KEY = "daycare_token";
const USER_KEY = "daycare_user";
const EXPIRES_KEY = "daycare_token_expires";
/** Refresh token 30 ngày ("Ghi nhớ đăng nhập"), lưu trong SecureStore */
const REFRESH_KEY = "daycare_refresh_token";
/** Email lần đăng nhập trước, điền sẵn ở màn đăng nhập */
export const LAST_EMAIL_KEY = "daycare_last_email";

/** Vai trò dùng trên mobile: Staff và FamilyMember. Các vai trò khác dùng web. */
export type MobileRole = "staff" | "family" | "other";
export const roleOf = (user: User | null): MobileRole =>
  !user ? "other" : user.roles.includes("Staff") ? "staff" : user.roles.includes("FamilyMember") ? "family" : "other";

const DEVICE_NAME = Platform.OS === "web" ? "Mobile web" : Platform.OS === "ios" ? "iPhone" : "Android";

type AuthState = {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<User>;
  logout: () => Promise<void>;
  /** Sau khi đổi mật khẩu: ghi nhớ cũ hết hiệu lực → đăng nhập lại ngầm để giữ phiên trên máy này */
  renewAfterPasswordChange: (newPassword: string) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  /** Lưu kết quả đăng nhập / làm mới */
  const persist = useCallback(async (result: AuthResult, keepOldRefresh = false) => {
    setToken(result.token);
    setTokenExpiry(result.expiresAt ?? null);
    const jobs: Promise<unknown>[] = [
      storage.set(TOKEN_KEY, result.token),
      storage.set(USER_KEY, JSON.stringify(result.user)),
      storage.set(EXPIRES_KEY, result.expiresAt ?? ""),
    ];
    if (result.refreshToken) jobs.push(storage.set(REFRESH_KEY, result.refreshToken));
    else if (!keepOldRefresh) jobs.push(storage.remove(REFRESH_KEY));
    await Promise.all(jobs);
    setUser(result.user);
  }, []);

  const clear = useCallback(async () => {
    setToken(null);
    setTokenExpiry(null);
    setUser(null);
    await Promise.all([TOKEN_KEY, USER_KEY, EXPIRES_KEY, REFRESH_KEY].map((k) => storage.remove(k)));
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = await storage.get(REFRESH_KEY).catch(() => null);
    // Thu hồi refresh token của máy này (lỗi mạng thì bỏ qua)
    if (refreshToken) void authApi.logout(refreshToken).catch(() => undefined);
    await clear();
  }, [clear]);

  /** Đổi refresh token lấy token mới; không được thì trả null (api.ts sẽ đăng xuất) */
  const refresh = useCallback(async (): Promise<string | null> => {
    const refreshToken = await storage.get(REFRESH_KEY).catch(() => null);
    if (!refreshToken) return null;
    try {
      const res = await fetch(`${API_URL}/api/auth/refresh`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      const json = (await res.json().catch(() => null)) as { success?: boolean; data?: AuthResult } | null;
      if (res.status === 401) await storage.remove(REFRESH_KEY); // hết hạn / bị thu hồi / đổi mật khẩu
      if (!res.ok || !json?.success || !json.data?.token) return null;
      await persist(json.data);
      return json.data.token;
    } catch {
      return null; // mất mạng: giữ refresh token để lần sau thử lại
    }
  }, [persist]);

  useEffect(() => {
    setUnauthorizedHandler(() => { void clear(); });
    setRefreshHandler(refresh);
    (async () => {
      try {
        const [savedToken, savedUser, savedExpires] = await Promise.all([storage.get(TOKEN_KEY), storage.get(USER_KEY), storage.get(EXPIRES_KEY)]);
        if (savedToken && savedUser) {
          setToken(savedToken);
          setTokenExpiry(savedExpires || null);
          setUser(JSON.parse(savedUser) as User);
        }
      } catch {
        // dữ liệu lưu hỏng thì coi như chưa đăng nhập
      } finally {
        tokenRestored();
        setReady(true);
      }
    })();
  }, [clear, refresh]);

  const login = useCallback(async (email: string, password: string, rememberMe = true) => {
    const result = await authApi.login(email.trim(), password, rememberMe, DEVICE_NAME);
    await persist(result);
    await storage.set(LAST_EMAIL_KEY, result.user.email);
    return result.user;
  }, [persist]);

  const renewAfterPasswordChange = useCallback(async (newPassword: string) => {
    const hadRefresh = await storage.get(REFRESH_KEY).catch(() => null);
    if (!hadRefresh || !user) return;
    try { await persist(await authApi.login(user.email, newPassword, true, DEVICE_NAME)); } catch { /* giữ token hiện tại tới khi hết hạn */ }
  }, [persist, user]);

  const value = useMemo(() => ({ user, ready, login, logout, renewAfterPasswordChange }), [user, ready, login, logout, renewAfterPasswordChange]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải dùng bên trong AuthProvider");
  return ctx;
};
