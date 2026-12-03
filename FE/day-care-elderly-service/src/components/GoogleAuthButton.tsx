import React, { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authService } from "../services/authService";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: "standard" | "icon";
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
              shape?: "rectangular" | "pill" | "circle" | "square";
              width?: number;
              locale?: string;
            }
          ) => void;
        };
      };
    };
  }
}

let gsiScriptPromise: Promise<void> | null = null;
let cachedClientId: string | null = null;
let inFlightConfigPromise: Promise<{ clientId: string; reachable: boolean }> | null = null;

function resolveServerGoogleClientId(): Promise<{ clientId: string; reachable: boolean }> {
  if (cachedClientId) {
    return Promise.resolve({ clientId: cachedClientId, reachable: true });
  }
  if (inFlightConfigPromise) {
    return inFlightConfigPromise;
  }

  inFlightConfigPromise = authService
    .getGoogleConfig()
    .then((res) => {
      const id = res.data?.clientId?.trim() || "";
      if (id) cachedClientId = id;
      return { clientId: id, reachable: true };
    })
    .catch(() => ({ clientId: "", reachable: false }))
    .finally(() => {
      inFlightConfigPromise = null;
    });

  return inFlightConfigPromise;
}

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      if (window.google?.accounts?.id) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          gsiScriptPromise = null;
          reject(new Error("Không tải được thư viện đăng nhập Google."));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error("Không tải được thư viện đăng nhập Google."));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

const GoogleLogo: React.FC = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.73-2.46 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.14H1.03v3.14C3.04 21.14 7.2 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.03 14.01c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.25H1.03C.37 7.56 0 9.04 0 11.7s.37 4.14 1.03 5.45l4-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.2 0 3.04 2.86 1.03 7.05l4 3.14c.98-2.95 3.73-5.14 6.97-5.14Z"
    />
  </svg>
);

interface Props {
  mode: "login" | "register";
  disabled?: boolean;
  onToken: (idToken: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export const GoogleAuthButton: React.FC<Props> = ({ mode, disabled, onToken, onError }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onTokenRef.current = onToken;
    onErrorRef.current = onError;
  }, [onToken, onError]);

  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
  const initialClientId = envClientId || cachedClientId || "";
  const [clientId, setClientId] = useState<string>(initialClientId);
  const [resolvingConfig, setResolvingConfig] = useState<boolean>(!initialClientId);
  const [configReachable, setConfigReachable] = useState<boolean>(!!initialClientId);
  const [gsiReady, setGsiReady] = useState(false);
  const [gsiFailed, setGsiFailed] = useState(false);

  // Nếu FE chưa khai báo VITE_GOOGLE_CLIENT_ID thì lấy từ BE GET /api/Auth/google-config
  useEffect(() => {
    if (clientId) return;
    let cancelled = false;
    void resolveServerGoogleClientId().then(({ clientId: id, reachable }) => {
      if (cancelled) return;
      setConfigReachable(reachable);
      if (id) setClientId(id);
      setResolvingConfig(false);
    });
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.google?.accounts?.id) return;
        setGsiFailed(false);

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response?.credential) {
              void onTokenRef.current(response.credential);
            } else {
              onErrorRef.current("Không nhận được mã xác thực từ Google. Vui lòng thử lại.");
            }
          },
        });

        containerRef.current.innerHTML = "";
        const width = Math.min(Math.max(containerRef.current.offsetWidth || 360, 220), 400);
        window.google.accounts.id.renderButton(containerRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: mode === "register" ? "signup_with" : "continue_with",
          shape: "rectangular",
          width,
          locale: "vi",
        });
        setGsiReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setGsiReady(false);
          setGsiFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, mode]);

  const fallbackLabel =
    mode === "register" ? "Đăng ký nhanh bằng Google (Gmail)" : "Đăng nhập bằng Google (Gmail)";

  const handleFallbackClick = () => {
    if (resolvingConfig) return;

    if (!clientId && !configReachable) {
      // Thử kết nối lại máy chủ BE (vd: Render vừa khởi động xong sau cold start)
      setResolvingConfig(true);
      void resolveServerGoogleClientId().then(({ clientId: id, reachable }) => {
        setConfigReachable(reachable);
        if (id) {
          setClientId(id);
        } else {
          onError(
            reachable
              ? "Đăng nhập Google chưa được cấu hình Google Client ID trên máy chủ."
              : "Không kết nối được máy chủ (Render có thể đang khởi động). Vui lòng thử lại sau vài giây."
          );
        }
        setResolvingConfig(false);
      });
      return;
    }

    if (!clientId) {
      onError(
        "Đăng nhập Google chưa được cấu hình Google Client ID (thêm Google:ClientId trong cấu hình Backend hoặc VITE_GOOGLE_CLIENT_ID)."
      );
      return;
    }

    if (gsiFailed) {
      onError("Không tải được dịch vụ Google Sign-In. Vui lòng kiểm tra mạng hoặc tắt trình chặn script.");
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative flex items-center py-1">
        <div className="grow border-t border-slate-200" />
        <span className="mx-3 shrink-0 text-xs font-medium text-slate-400">
          {mode === "register" ? "Hoặc dùng tài khoản Gmail" : "Hoặc"}
        </span>
        <div className="grow border-t border-slate-200" />
      </div>

      {clientId && !gsiFailed ? (
        <div className="relative min-h-[42px] w-full flex items-center justify-center">
          <div
            ref={containerRef}
            className={`w-full flex justify-center transition-opacity ${
              disabled ? "pointer-events-none opacity-60" : ""
            }`}
          />
          {!gsiReady && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              Đang tải nút Google...
            </div>
          )}
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          disabled={disabled || resolvingConfig}
          onClick={handleFallbackClick}
          className="w-full h-10 rounded-xl border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50"
        >
          {resolvingConfig ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-slate-500" />
              <span>Đang kết nối đăng nhập Google...</span>
            </>
          ) : (
            <>
              <GoogleLogo />
              <span>{fallbackLabel}</span>
            </>
          )}
        </Button>
      )}
    </div>
  );
};

export default GoogleAuthButton;
