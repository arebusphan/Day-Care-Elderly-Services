import React, { useState } from "react";
import { Loader2, Lock, Mail, KeyRound, AlertCircle, CheckCircle2 } from "lucide-react";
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

/** Quên mật khẩu 2 bước: (1) nhập email nhận mã 6 số, (2) nhập mã + mật khẩu mới */
export const ForgotPasswordForm: React.FC<Props> = ({ initialEmail = "", onDone, onCancel }) => {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    const err = emailError(email);
    if (err) return setError(err);
    setLoading(true);
    try {
      const res = await authService.forgotPassword(email.trim());
      setInfo(res.message || "Đã gửi mã, vui lòng kiểm tra email.");
      setStep("code");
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
      await authService.resetPassword({ email: email.trim(), code: code.trim(), newPassword: password, confirmNewPassword: confirm });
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
      <div>
        <p className="text-sm font-semibold text-slate-800">Quên mật khẩu</p>
        <p className="text-xs text-slate-500">
          {step === "email" ? "Nhập email đã đăng ký, chúng tôi gửi mã xác nhận 6 số (hiệu lực 15 phút)." : `Nhập mã đã gửi tới ${email.trim()} và mật khẩu mới.`}
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" /><span>{error}</span>
        </div>
      )}
      {info && !error && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /><span>{info}</span>
        </div>
      )}

      {step === "email" ? (
        <form onSubmit={sendCode} className="space-y-4">
          <div className="space-y-1.5">
            <Label className={label}>Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input type="email" autoComplete="email" placeholder="nguyenvana@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
            </div>
          </div>
          <Button type="submit" disabled={loading} className="h-10 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 font-semibold text-white">
            {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Đang gửi mã...</> : "Gửi mã xác nhận"}
          </Button>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-3">
          <div className="space-y-1">
            <Label className={label}>Mã xác nhận (6 số)</Label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={`${field} tracking-[0.3em]`} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className={label}>Mật khẩu mới</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input type="password" autoComplete="new-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
              </div>
            </div>
            <div className="space-y-1">
              <Label className={label}>Xác nhận</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input type="password" autoComplete="new-password" placeholder="••••••••" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={field} />
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500">Mật khẩu mới: {PASSWORD_RULE_TEXT}</p>
          <Button type="submit" disabled={loading} className="h-10 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 font-semibold text-white">
            {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Đang đặt lại...</> : "Đặt lại mật khẩu"}
          </Button>
          <button type="button" disabled={loading} onClick={() => void sendCode()} className="w-full text-xs text-blue-600 hover:underline disabled:opacity-50">
            Chưa nhận được mã? Gửi lại
          </button>
        </form>
      )}

      <button type="button" onClick={onCancel} className="w-full text-xs text-slate-500 hover:text-slate-800">← Quay lại đăng nhập</button>
    </div>
  );
};

export default ForgotPasswordForm;
