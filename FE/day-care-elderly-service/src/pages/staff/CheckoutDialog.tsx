import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Phone, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import attendanceService from "../../services/attendanceService";
import type { PickupPerson } from "../../services/attendanceService";

interface Props {
  person: { elderlyId: number; fullName: string; emergencyContactName?: string | null; emergencyContactPhone?: string | null } | null;
  onClose: () => void;
  onDone: () => void;
}

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

/** Checkout by an authorized pickup or a staff-attested direct family phone call. */
export function CheckoutDialog({ person, onClose, onDone }: Props) {
  const [list, setList] = useState<PickupPerson[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [chosen, setChosen] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [phoneMode, setPhoneMode] = useState(false);
  const [pickupName, setPickupName] = useState("");
  const [phoneConfirmed, setPhoneConfirmed] = useState(false);
  const elderlyId = person?.elderlyId;

  useEffect(() => {
    if (elderlyId == null) return;
    let cancelled = false;
    setList([]);
    setChosen(null);
    setError("");
    setLoadError("");
    setLoading(true);
    attendanceService.getPickupPersons(elderlyId)
      .then((people) => { if (!cancelled) setList(people); })
      .catch((err) => { if (!cancelled) setLoadError(errMsg(err, "Không tải được danh sách người đón.")); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [elderlyId, refresh]);

  if (!person) return null;

  const contactPhone = person.emergencyContactPhone?.trim() || "";
  const chosenPerson = list.find((p) => p.pickupPersonId === chosen);
  const canSubmit = phoneMode
    ? !!contactPhone && !!pickupName.trim() && phoneConfirmed
    : !loading && !loadError && chosenPerson != null && /^[0-9]{4}$/.test(chosenPerson.idCardLast4);

  const submit = async () => {
    if (!canSubmit || saving) return;
    setSaving(true);
    setError("");
    try {
      if (phoneMode) {
        await attendanceService.checkOut(person.elderlyId, false, {
          confirmedByPhone: true,
          phoneConfirmedPickupName: pickupName.trim(),
          phoneConfirmedContactPhone: contactPhone,
        });
      } else if (chosen != null) {
        await attendanceService.checkOut(person.elderlyId, false, { pickupPersonId: chosen, confirmedPickupInPerson: true });
      } else return;
      toast.success(`Đã ghi nhận check-out ${person.fullName}.`);
      onDone();
      onClose();
    } catch (err) {
      setError(errMsg(err, "Không check-out được. Chưa được bàn giao."));
      if (phoneMode) setPhoneConfirmed(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!person} onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald-600" /> Người đón — {person.fullName}
          </DialogTitle>
          <DialogDescription>Hỏi họ tên và yêu cầu người đến đón tự đọc SĐT, xuất trình CCCD để đối chiếu trực tiếp.</DialogDescription>
        </DialogHeader>
        {phoneMode ? (
          <div className="space-y-3">
            <button type="button" className="text-sm font-medium text-teal-700 underline" disabled={saving}
              onClick={() => { setPhoneMode(false); setPhoneConfirmed(false); setError(""); }}>
              Quay lại danh sách người đón
            </button>
            <p className="text-sm text-slate-600">Gọi trực tiếp cho gia đình theo số liên hệ đã lưu trong hồ sơ, không dùng số do người đến đón cung cấp.</p>
            {contactPhone ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50 p-3">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-teal-900">{person.emergencyContactName || "Liên hệ gia đình"}</p>
                  <p className="text-teal-800">{contactPhone}</p>
                </div>
                <a href={`tel:${contactPhone.replace(/[^+0-9]/g, "")}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-teal-700 px-3 py-2 text-xs font-semibold text-white">
                  <Phone className="size-3.5" /> Gọi điện
                </a>
              </div>
            ) : (
              <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
                Hồ sơ chưa có số liên hệ gia đình. Không bàn giao, báo quản lý để hỗ trợ.
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="phone-pickup-name">Họ tên người thực tế đến đón *</Label>
              <Input id="phone-pickup-name" maxLength={150} disabled={saving || !contactPhone} value={pickupName}
                onChange={(e) => { setPickupName(e.target.value); setPhoneConfirmed(false); setError(""); }} />
            </div>
            <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
              <input type="checkbox" className="mt-1" checked={phoneConfirmed} disabled={saving || !contactPhone || !pickupName.trim()}
                onChange={(e) => { setPhoneConfirmed(e.target.checked); setError(""); }} />
              Tôi đã gọi số trong hồ sơ, gia đình xác nhận đúng danh tính và đồng ý cho người này đón cụ.
            </label>
            <p className="text-xs text-slate-500">Không liên lạc được hoặc gia đình không đồng ý: không bàn giao.</p>
          </div>
        ) : loading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Đang tải danh sách người đón...</p>
        ) : loadError ? (
          <div className="space-y-2">
            <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>
            <Button variant="outline" size="sm" onClick={() => setRefresh((v) => v + 1)}>Thử lại</Button>
          </div>
        ) : list.length === 0 ? (
          <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
            Gia đình chưa đăng ký người đón. Hãy liên hệ gia đình trước khi bàn giao.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="max-h-60 space-y-2 overflow-y-auto">
              {list.map((p) => (
                <label key={p.pickupPersonId}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${chosen === p.pickupPersonId ? "border-emerald-500 bg-emerald-50" : ""}`}>
                  <span className="min-w-0">
                    <span className="font-medium">{p.fullName}</span>
                    <span className="block text-xs text-muted-foreground">SĐT: {p.phoneNumber}{p.relationship ? ` · ${p.relationship}` : ""}</span>
                    <span className="mt-1 block text-sm font-medium">4 số cuối CCCD: {/^[0-9]{4}$/.test(p.idCardLast4) ? p.idCardLast4 : "Chưa có thông tin hợp lệ"}</span>
                  </span>
                  <input type="radio" name="pickup" disabled={saving} checked={chosen === p.pickupPersonId}
                    onChange={() => { setChosen(p.pickupPersonId); setError(""); }} />
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500">Chọn người đã đối chiếu khớp tên, SĐT và 4 số cuối CCCD. Không bàn giao nếu chưa xác minh được.</p>
          </div>
        )}
        {!phoneMode && !loading && (
          <Button variant="outline" className="w-full" disabled={saving} onClick={() => { setPhoneMode(true); setChosen(null); setPhoneConfirmed(false); setError(""); }}>
            <Phone className="size-4" /> Không có trong danh sách / Gọi xác nhận
          </Button>
        )}
        {error && <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>Đóng</Button>
          <Button onClick={submit} disabled={saving || !canSubmit}>
            {saving && <Loader2 className="animate-spin" />}
            Đã có người thân đón
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default CheckoutDialog;
