import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import attendanceService from "../../services/attendanceService";
import type { AttendanceItem } from "../../services/attendanceService";

interface Props {
  item: AttendanceItem | null;
  onClose: () => void;
  onDone: () => void;
}

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const toTimeInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const combineLocal = (date: string, time: string) => `${date}T${time}:00`;

/** Staff phụ trách nhóm: sửa giờ check-in / check-out; gia đình được thông báo. */
export function CorrectAttendanceDialog({ item, onClose, onDone }: Props) {
  const [checkInTime, setCheckInTime] = useState("");
  const [checkOutTime, setCheckOutTime] = useState("");
  const [clearCheckOut, setClearCheckOut] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!item) return;
    setCheckInTime(toTimeInput(item.checkInAt));
    setCheckOutTime(toTimeInput(item.checkOutAt));
    setClearCheckOut(false);
  }, [item]);

  if (!item) return null;

  const hadCheckOut = !!item.checkOutAt;

  const submit = async () => {
    if (!checkInTime) return toast.error("Nhập giờ check-in.");
    if (hadCheckOut && !clearCheckOut && !checkOutTime) return toast.error("Nhập giờ check-out hoặc chọn hủy check-out.");
    if (!clearCheckOut && checkOutTime && checkOutTime < checkInTime) {
      return toast.error("Giờ check-out phải sau hoặc bằng giờ check-in.");
    }

    setSaving(true);
    try {
      await attendanceService.correct(item.attendanceId, {
        checkInAt: combineLocal(item.attendanceDate, checkInTime),
        checkOutAt: !clearCheckOut && checkOutTime ? combineLocal(item.attendanceDate, checkOutTime) : undefined,
        clearCheckOut: clearCheckOut || undefined,
      });
      toast.success(`Đã sửa điểm danh ${item.elderlyName}.`);
      onDone();
      onClose();
    } catch (err) {
      toast.error(errMsg(err, "Không sửa được điểm danh."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="size-4 text-teal-700" /> Sửa điểm danh · {item.elderlyName}
          </DialogTitle>
          <DialogDescription>
            Gia đình sẽ nhận thông báo về giờ điểm danh mới.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label htmlFor="correct-checkin">Giờ check-in</Label>
            <Input id="correct-checkin" type="time" value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} className="mt-1" />
          </div>

          {(hadCheckOut || checkOutTime) && (
            <div className="space-y-2">
              <div>
                <Label htmlFor="correct-checkout">Giờ check-out</Label>
                <Input
                  id="correct-checkout"
                  type="time"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                  disabled={clearCheckOut}
                  className="mt-1"
                />
              </div>
              {hadCheckOut && (
                <Label className="flex items-center gap-2 font-normal text-slate-700">
                  <Checkbox checked={clearCheckOut} onCheckedChange={(v) => setClearCheckOut(!!v)} />
                  Hủy check-out (cụ vẫn đang có mặt)
                </Label>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Hủy</Button>
          <Button type="button" onClick={() => void submit()} disabled={saving}>
            {saving ? "Đang lưu…" : "Lưu chỉnh sửa"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default CorrectAttendanceDialog;
