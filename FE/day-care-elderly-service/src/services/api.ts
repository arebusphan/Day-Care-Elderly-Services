import axios, { type AxiosRequestConfig } from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5075";

/** Khóa lưu phiên đăng nhập trong localStorage */
export const AUTH_KEYS = {
  token: "auth_token",
  user: "auth_user",
  expiresAt: "auth_expires_at",
  /** Chỉ có khi tích "Ghi nhớ đăng nhập" (refresh token 30 ngày) */
  refresh: "auth_refresh_token",
} as const;

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

type AuthPayload = { token: string; expiresAt?: string; refreshToken?: string | null; user?: unknown };

/** Lưu token mới (đăng nhập hoặc làm mới) */
export function saveAuth(data: AuthPayload) {
  localStorage.setItem(AUTH_KEYS.token, data.token);
  if (data.expiresAt) localStorage.setItem(AUTH_KEYS.expiresAt, data.expiresAt);
  else localStorage.removeItem(AUTH_KEYS.expiresAt);
  if (data.refreshToken) localStorage.setItem(AUTH_KEYS.refresh, data.refreshToken);
  if (data.user) localStorage.setItem(AUTH_KEYS.user, JSON.stringify(data.user));
}

export function clearAuth() {
  Object.values(AUTH_KEYS).forEach((k) => localStorage.removeItem(k));
}

let refreshing: Promise<string | null> | null = null;

/**
 * Đổi refresh token lấy access token mới. Nhiều request 401 cùng lúc chỉ gọi 1 lần.
 * Trả null nếu không ghi nhớ đăng nhập hoặc refresh token đã hết hạn / bị thu hồi.
 */
export function refreshSession(): Promise<string | null> {
  const refreshToken = localStorage.getItem(AUTH_KEYS.refresh);
  if (!refreshToken) return Promise.resolve(null);
  refreshing ??= axios
    .post(`${API_BASE_URL}/api/auth/refresh`, { refreshToken })
    .then((res) => {
      const data = res.data?.data;
      if (!res.data?.success || !data?.token) return null;
      saveAuth(data);
      window.dispatchEvent(new CustomEvent("auth:refreshed", { detail: data }));
      return data.token as string;
    })
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Token còn hạn hơn 1 phút thì dùng luôn, sắp hết thì làm mới trước (dùng cho SignalR) */
export async function getFreshToken(): Promise<string | null> {
  const token = localStorage.getItem(AUTH_KEYS.token);
  const expiresAt = Date.parse(localStorage.getItem(AUTH_KEYS.expiresAt) ?? "");
  if (token && (Number.isNaN(expiresAt) || expiresAt - Date.now() > 60_000)) return token;
  return (await refreshSession()) ?? token;
}

// Request interceptor to attach JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(AUTH_KEYS.token);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 401: thử làm mới phiên bằng refresh token rồi gửi lại 1 lần; không được thì đăng xuất
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined;
    const url = (original?.url ?? "").toLowerCase();
    // API đăng nhập công khai: 401 là sai mật khẩu / token hỏng, không làm mới phiên
    const isAuthCall = /\/api\/auth\/(login|refresh|logout|google|register|forgot-password|reset-password)/.test(url);
    if (error.response?.status === 401 && original && !isAuthCall) {
      const hadToken = !!localStorage.getItem(AUTH_KEYS.token);
      if (hadToken) {
        const newToken = original._retried ? null : await refreshSession();
        if (newToken) {
          original._retried = true;
          original.headers = { ...(original.headers ?? {}), Authorization: `Bearer ${newToken}` };
          return api.request(original);
        }
        clearAuth();
        window.dispatchEvent(new Event("auth:logout"));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
