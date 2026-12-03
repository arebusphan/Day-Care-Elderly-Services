import React, { useEffect, useState } from "react";
import { Loader2, Lock, Mail, KeyRound, AlertCircle, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authService } from "../services/authService";
import { apiErrorMessage } from "../lib/apiError";
import { PASSWORD_RULE_TEXT, emailError, passwordError } from "../lib/authValidation";

interface Props {
  initialEmail?: string;
  /** Đặt lại xong: quay về đăng nhập, điền sẵn email */
  onDone: (email: string) => void;
  onCancel: () => void;
}

/** Quên mật khẩu 2 bước: (1) nhập Gmail nhận mã 6 số, (2) nhập mã + mật khẩu mới */
export const ForgotPasswordForm: React.FC<Props> = ({ initialEmail = "", onDone, onCancel }) => {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    const err = emailError(email);
    if (err) return setError(err);
    setLoading(true);
    try {
      const res = await authService.forgotPassword(email.trim());
      if (!res.success) {
        setError(res.message || "Không gửi được mã. Vui lòng thử lại.");
        return;
      }
      setInfo(res.message || "Đã gửi mã tới Gmail của bạn, vui lòng kiểm tra hộp thư (cả mục Spam).");
      setStep("code");
      setCooldown(60);
    } catch (ex) {
      setError(apiErrorMessage(ex, "Không gửi được mã. Vui lòng thử lại."));
    } finally {
      setLoading(false);
    }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    // Cùng quy tắc với BE (ResetPasswordDto)
    const errs = [
      ...(/^\d{6}$/.test(code.trim()) ? [] : ["Mã xác nhận gồm 6 chữ số."]),
      ...(passwordError(password, "Mật khẩu mới") ? [passwordError(password, "Mật khẩu mới")!] : []),
      ...(password === confirm ? [] : ["Xác nhận mật khẩu mới không khớp."]),
    ];
    if (errs.length) return setError(errs.join(" "));
    setLoading(true);
    try {
      const res = await authService.resetPassword({
        email: email.trim(),
        code: code.trim(),
        newPassword: password,
        confirmNewPassword: confirm,
      });
      if (!res.success) {
        setError(res.message || "Không đặt lại được mật khẩu.");
        return;
      }
      onDone(email.trim());
    } catch (ex) {
      setError(apiErrorMessage(ex, "Không đặt lại được mật khẩu."));
    } finally {
      setLoading(false);
    }
  };

  const field = "pl-9 pr-3 py-2 text-sm rounded-xl border-slate-200 focus:border-blue-500 focus:ring-blue-500/20";
  const label = "text-xs font-semibold uppercase text-slate-500 tracking-wider";

  return (
    <div className="space-y-4 pt-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-800">Quên mật khẩu</p>
          <p className="text-xs text-slate-500">
            {step === "email"
              ? "Nhập địa chỉ Gmail đã đăng ký, hệ thống sẽ gửi mã xác nhận 6 số (hiệu lực 15 phút)."
              : `Nhập mã 6 số đã gửi tới ${email.trim()} và mật khẩu mới.`}
          </p>
        </div>
        {step === "code" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setStep("email");
              setError(null);
              setInfo(null);
              setCode("");
            }}
            className="shrink-0 text-xs font-medium text-blue-600 hover:underline"
          >
            Đổi email
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}
      {info && !error && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{info}</span>
        </div>
      )}

      {step === "email" ? (
        <form onSubmit={sendCode} className="space-y-4">
          <div className="space-y-1.5">
            <Label className={label}>Email / Gmail</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                type="email"
                autoComplete="email"
                placeholder="nguyenvana@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={field}
              />
            </div>
          </div>
          <Button
            type="submit"
            disabled={loading}
            className="h-10 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 font-semibold text-white"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Đang gửi mã...
              </>
            ) : (
              "Gửi mã xác nhận về Gmail"
            )}
          </Button>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-3">
          <div className="space-y-1">
            <Label className={label}>Mã xác nhận (6 số)</Label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className={`${field} tracking-[0.3em]`}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className={label}>Mật khẩu mới</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 pr-8 py-2 text-sm rounded-xl border-slate-200 focus:border-blue-500 focus:ring-blue-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <Label className={label}>Xác nhận</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className={field}
                />
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500">Mật khẩu mới: {PASSWORD_RULE_TEXT}</p>
          <Button
            type="submit"
            disabled={loading}
            className="h-10 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 font-semibold text-white"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Đang đặt lại...
              </>
            ) : (
              "Đặt lại mật khẩu"
            )}
          </Button>
          <button
            type="button"
            disabled={loading || cooldown > 0}
            onClick={() => void sendCode()}
            className="w-full text-xs text-blue-600 hover:underline disabled:text-slate-400 disabled:no-underline"
          >
            {cooldown > 0
              ? `Gửi lại mã sau ${cooldown}s`
              : "Chưa nhận được mã? Gửi lại"}
          </button>
        </form>
      )}

      <button type="button" onClick={onCancel} className="w-full text-xs text-slate-500 hover:text-slate-800">
        ← Quay lại đăng nhập
      </button>
    </div>
  );
};

export default ForgotPasswordForm;
