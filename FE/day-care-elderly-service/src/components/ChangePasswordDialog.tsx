import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authService } from "../services/authService";
import { AUTH_KEYS } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { apiErrorMessage } from "../lib/apiError";
import { useLanguage } from "../i18n/LanguageContext";
import { PASSWORD_RULE_TEXT, validateChangePassword } from "../lib/authValidation";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const empty = { currentPassword: "", newPassword: "", confirmNewPassword: "" };

export function ChangePasswordDialog({ open, onOpenChange }: Props) {
  const { tr, lang } = useLanguage();
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const { user, login } = useAuth();

  const close = (o: boolean) => {
    if (!o) {
      setForm(empty);
      setErrors([]);
    }
    onOpenChange(o);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Cùng quy tắc với BE (ChangePasswordDto)
    const errs = validateChangePassword(form);
    setErrors(errs);
    if (errs.length) return;

    setSaving(true);
    try {
      const res = await authService.changePassword(form);
      if (res.success) {
        // Đổi mật khẩu làm mọi "Ghi nhớ đăng nhập" cũ hết hiệu lực → máy này đăng nhập lại ngầm để giữ phiên
        if (user && localStorage.getItem(AUTH_KEYS.refresh)) {
          await login({ email: user.email, password: form.newPassword, rememberMe: true, deviceName: "Web" }).catch(() => undefined);
        }
        toast.success(res.message || tr("Đã đổi mật khẩu.", "Password changed."));
        close(false);
      } else {
        setErrors(res.errors?.length ? res.errors : [res.message || tr("Không đổi được mật khẩu.", "Could not change the password.")]);
      }
    } catch (err) {
      setErrors([apiErrorMessage(err, tr("Không đổi được mật khẩu.", "Could not change the password."))]);
    } finally {
      setSaving(false);
    }
  };

  const field = (id: keyof typeof empty, label: string, autoComplete: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`pw-${id}`}>{label}</Label>
      <Input
        id={`pw-${id}`}
        type="password"
        autoComplete={autoComplete}
        value={form[id]}
        onChange={(e) => setForm({ ...form, [id]: e.target.value })}
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{tr("Đổi mật khẩu", "Change password")}</DialogTitle>
          <DialogDescription>
            {lang === "en" ? <>New password: at least 8 characters, including letters and numbers. If you signed up with Google and never set a password, log out and choose &ldquo;Forgot password&rdquo; to receive a code by Gmail.</> : <>Mật khẩu mới: {PASSWORD_RULE_TEXT} Nếu đăng ký bằng Google và chưa từng đặt mật khẩu, hãy đăng xuất rồi chọn &ldquo;Quên mật khẩu&rdquo; để nhận mã qua Gmail.</>}
          </DialogDescription>
        </DialogHeader>
        <form id="change-pw-form" onSubmit={submit} className="grid gap-3">
          {errors.length > 0 && (
            <ul className="list-inside list-disc rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {errors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          {field("currentPassword", tr("Mật khẩu hiện tại", "Current password"), "current-password")}
          {field("newPassword", tr("Mật khẩu mới", "New password"), "new-password")}
          {field("confirmNewPassword", tr("Nhập lại mật khẩu mới", "Confirm new password"), "new-password")}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            {tr("Hủy", "Cancel")}
          </Button>
          <Button type="submit" form="change-pw-form" disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            {tr("Đổi mật khẩu", "Change password")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ChangePasswordDialog;
