import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CalendarX, Loader2, Pencil, Plus, Trash2, UserCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import pickupAbsenceService from "../../services/pickupAbsenceService";
import type { AbsenceReport, SavePickupPersonDto } from "../../services/pickupAbsenceService";
import type { PickupPerson } from "../../services/attendanceService";
import { localToday, nextWorkingDay } from "../../lib/date";
import { useLanguage } from "../../i18n/LanguageContext";

interface Props {
  elderly: { elderlyId: number; fullName: string }[];
}

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string; errors?: string[] } } })?.response?.data?.errors?.filter((e) => e !== "ACCESS_DENIED").join(" ") ||
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
  fallback;
const EMPTY: SavePickupPersonDto = { fullName: "", relationship: "", phoneNumber: "", idCardLast4: "" };

/** BR-30 người được đón + SR-32 báo vắng (phía gia đình) */
export function PickupAbsencePanel({ elderly }: Props) {
  const { tr, locale } = useLanguage();
  const fmtDate = (d: string) => new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString(locale, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const items = useMemo(() => elderly.map((e) => ({ value: String(e.elderlyId), label: e.fullName })), [elderly]);
  const [elderlyId, setElderlyId] = useState<string | null>(items[0]?.value ?? null);
  const [pickups, setPickups] = useState<PickupPerson[]>([]);
  const [absences, setAbsences] = useState<AbsenceReport[]>([]);

  const [editing, setEditing] = useState<PickupPerson | "new" | null>(null);
  const [form, setForm] = useState<SavePickupPersonDto>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [pickupLoading, setPickupLoading] = useState(true);
  const [pickupLoadError, setPickupLoadError] = useState(false);
  const requestVersion = useRef(0);

  const [absDate, setAbsDate] = useState(nextWorkingDay());
  const [absReason, setAbsReason] = useState("");
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (!elderlyId && items[0]) setElderlyId(items[0].value);
  }, [items, elderlyId]);

  const load = useCallback(async () => {
    if (!elderlyId) return;
    const version = ++requestVersion.current;
    setPickupLoadError(false);
    setPickupLoading(true);
    try {
      const [p, a] = await Promise.all([pickupAbsenceService.listPickup(Number(elderlyId)), pickupAbsenceService.listAbsences()]);
      if (version !== requestVersion.current) return;
      setPickups(p.data ?? []);
      setAbsences((a.data ?? []).filter((x) => x.elderlyId === Number(elderlyId)));
    } catch (err) {
      if (version !== requestVersion.current) return;
      setPickupLoadError(true);
      toast.error(errMsg(err, tr("Không tải được dữ liệu.", "Could not load data.")));
    } finally {
      if (version === requestVersion.current) setPickupLoading(false);
    }
  }, [elderlyId]);

  useEffect(() => {
    load();
  }, [load]);

  if (items.length === 0) return null;

  const openEdit = (p: PickupPerson | "new") => {
    setEditing(p);
    setForm(p === "new" ? EMPTY : { fullName: p.fullName, relationship: p.relationship ?? "", phoneNumber: p.phoneNumber, idCardLast4: p.idCardLast4 });
  };

  const savePickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elderlyId || !editing) return;
    const dto = { ...form, fullName: form.fullName.trim(), phoneNumber: form.phoneNumber.trim(), relationship: form.relationship?.trim() || null };
    if (!dto.fullName || !/^(0|\+84)\d{9,10}$/.test(dto.phoneNumber) || !/^\d{4}$/.test(dto.idCardLast4)) {
      toast.error(tr("Nhập họ tên, số điện thoại hợp lệ và đúng 4 số cuối CCCD.", "Enter a name, valid phone number and exactly four ID digits."));
      return;
    }
    setSaving(true);
    try {
      const res = editing === "new"
        ? await pickupAbsenceService.addPickup(Number(elderlyId), dto)
        : await pickupAbsenceService.updatePickup(editing.pickupPersonId, dto);
      if (!res.success) throw new Error(res.message);
      toast.success(res.message);
      setEditing(null);
      load();
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || tr("Không lưu được.", "Could not save.")));
    } finally {
      setSaving(false);
    }
  };

  const removePickup = async (p: PickupPerson) => {
    if (!window.confirm(tr(`Xóa ${p.fullName} khỏi danh sách được đón?`, `Remove ${p.fullName} from the pickup list?`))) return;
    try {
      await pickupAbsenceService.removePickup(p.pickupPersonId);
      toast.success(tr("Đã xóa.", "Removed."));
      load();
    } catch (err) {
      toast.error(errMsg(err, tr("Không xóa được.", "Could not remove.")));
    }
  };

  const report = async () => {
    if (!elderlyId) return;
    setReporting(true);
    try {
      const res = await pickupAbsenceService.reportAbsence(Number(elderlyId), absDate, absReason.trim() || undefined);
      if (!res.success) throw new Error(res.message);
      toast.success(res.message);
      setAbsReason("");
      load();
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || tr("Không báo vắng được.", "Could not report absence.")));
    } finally {
      setReporting(false);
    }
  };

  const cancelAbsence = async (a: AbsenceReport) => {
    try {
      await pickupAbsenceService.cancelAbsence(a.absenceId);
      toast.success(tr("Đã hủy báo vắng.", "Absence report cancelled."));
      load();
    } catch (err) {
      toast.error(errMsg(err, tr("Không hủy được.", "Could not cancel.")));
    }
  };

  const today = localToday();

  return (
    <div className="space-y-4">
      {items.length > 1 && (
        <Select items={items} value={elderlyId} onValueChange={(v) => { if (v !== elderlyId) { requestVersion.current++; setPickups([]); setAbsences([]); setPickupLoading(true); setEditing(null); setElderlyId(v as string | null); } }}>
          <SelectTrigger className="w-64"><SelectValue placeholder={tr("Chọn người thân", "Select a relative")} /></SelectTrigger>
          <SelectContent>
            {items.map((it) => <SelectItem key={it.value} value={it.value}>{it.label}</SelectItem>)}
          </SelectContent>
        </Select>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm"><UserCheck className="size-4 text-emerald-600" /> {tr("Người được phép đón", "Authorized pickup people")}</CardTitle>
            <CardDescription>{tr("Đăng ký người đón hộ bằng họ tên, SĐT và 4 số cuối CCCD. Đăng ký không tự hết hạn, hãy xóa khi không còn nhu cầu.", "Register a pickup person with their name, phone and last four ID digits. The registration does not expire automatically; remove it when no longer needed.")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button size="sm" className="w-full sm:w-auto" onClick={() => openEdit("new")} disabled={pickupLoading || pickupLoadError || pickups.length >= 5}><Plus /> {tr("Thêm người đón", "Add pickup person")}</Button>
            {pickups.length >= 5 && <p className="text-xs text-muted-foreground">{tr("Đã đủ tối đa 5 người được đón. Xóa người không còn cần thiết để thêm mới.", "The maximum of 5 pickup people has been reached. Remove someone to add another.")}</p>}
            {pickupLoading ? (
              <p className="text-xs text-muted-foreground">{tr("Đang tải danh sách...", "Loading...")}</p>
            ) : pickupLoadError ? (
              <Button variant="outline" size="sm" onClick={() => void load()}>{tr("Thử tải lại", "Retry")}</Button>
            ) : pickups.length === 0 ? (
              <p className="rounded-md bg-amber-50 p-3 text-xs text-amber-800">{tr("Chưa có người được đón. Hãy thêm ít nhất một người trước ngày đầu tiên đến trung tâm.", "No pickup person yet. Please add at least one before the first day at the center.")}</p>
            ) : (
              <ul className="divide-y rounded-lg border text-sm">
                {pickups.map((p) => (
                  <li key={p.pickupPersonId} className="flex items-center justify-between px-3 py-2">
                    <span>
                      <span className="font-medium">{p.fullName}</span>
                      <span className="block text-xs text-muted-foreground">{p.relationship ?? tr("Người đón hộ", "Pickup person")} · {p.phoneNumber} · {tr("CCCD", "ID")} ••••{p.idCardLast4}</span>
                    </span>
                    <span className="flex gap-1">
                      <Button variant="ghost" size="icon-sm" onClick={() => openEdit(p)}><Pencil /></Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => removePickup(p)}><Trash2 className="text-destructive" /></Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm"><CalendarX className="size-4 text-rose-500" /> {tr("Báo vắng", "Report absence")}</CardTitle>
            <CardDescription>{tr("Trung tâm sẽ không xếp chỗ cho ngày đã báo vắng.", "The center will not reserve a spot for days you report absent.")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="abs-date">{tr("Ngày vắng", "Absence date")}</Label>
                <Input id="abs-date" type="date" min={today} className="w-40" value={absDate} onChange={(e) => setAbsDate(e.target.value)} />
              </div>
              <div className="min-w-40 flex-1 space-y-1.5">
                <Label htmlFor="abs-reason">{tr("Lý do", "Reason")}</Label>
                <Input id="abs-reason" placeholder={tr("Đi khám, việc gia đình...", "Medical visit, family matters...")} value={absReason} onChange={(e) => setAbsReason(e.target.value)} />
              </div>
              <Button onClick={report} disabled={reporting}>{reporting && <Loader2 className="animate-spin" />}{tr("Báo vắng", "Report absence")}</Button>
            </div>
            {absences.length > 0 && (
              <ul className="divide-y rounded-lg border text-sm">
                {absences.map((a) => (
                  <li key={a.absenceId} className="flex items-center justify-between px-3 py-2">
                    <span>
                      {fmtDate(a.absenceDate)}
                      {a.reason && <span className="block text-xs text-muted-foreground">{a.reason}</span>}
                    </span>
                    {a.absenceDate >= today && (
                      <Button variant="ghost" size="sm" onClick={() => cancelAbsence(a)}>{tr("Hủy", "Cancel")}</Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && !saving && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? tr("Thêm người đón", "Add pickup person") : tr("Sửa người được đón", "Edit pickup person")}</DialogTitle>
            <DialogDescription>{tr("Nhân viên sẽ đối chiếu họ tên, SĐT và 4 số cuối CCCD trước khi giao cụ.", "Staff will compare the name, phone number and last 4 ID digits before handover.")}</DialogDescription>
          </DialogHeader>
          <form id="pickup-form" onSubmit={savePickup} className="grid gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pk-name">{tr("Họ tên *", "Full name *")}</Label>
              <Input id="pk-name" required maxLength={150} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pk-phone">{tr("Số điện thoại *", "Phone number *")}</Label>
              <Input id="pk-phone" type="tel" required value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pk-last4">{tr("4 số cuối CCCD *", "Last 4 digits of ID *")}</Label>
              <Input id="pk-last4" required pattern="[0-9]{4}" inputMode="numeric" maxLength={4} className="w-28" value={form.idCardLast4} onChange={(e) => setForm({ ...form, idCardLast4: e.target.value.replace(/\D/g, "") })} />
            </div>
          </form>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setEditing(null)}>{tr("Hủy", "Cancel")}</Button>
            <Button type="submit" form="pickup-form" disabled={saving}>{saving && <Loader2 className="animate-spin" />}{tr("Lưu", "Save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PickupAbsencePanel;
