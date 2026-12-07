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

/** Staff phụ trách nhóm: sửa điểm danh sau khi đã xác nhận; chỉ cụ được sửa mới nhận noti. */
export function CorrectAttendanceDialog({ item, onClose, onDone }: Props) {
  const [absent, setAbsent] = useState(false);
  const [checkInTime, setCheckInTime] = useState("");
  const [checkOutTime, setCheckOutTime] = useState("");
  const [clearCheckOut, setClearCheckOut] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!item) return;
    setAbsent(item.status === "Absent");
    setCheckInTime(toTimeInput(item.checkInAt));
    setCheckOutTime(toTimeInput(item.checkOutAt));
    setClearCheckOut(false);
  }, [item]);

  if (!item) return null;

  const hadCheckOut = !!item.checkOutAt;

  const submit = async () => {
    if (absent) {
      setSaving(true);
      try {
        await attendanceService.correct(item.attendanceId, { status: "Absent" });
        toast.success(`Đã cập nhật ${item.elderlyName} thành vắng mặt.`);
        onDone();
        onClose();
      } catch (err) {
        toast.error(errMsg(err, "Không sửa được điểm danh."));
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!checkInTime) return toast.error("Nhập giờ check-in.");
    if (hadCheckOut && !clearCheckOut && !checkOutTime) return toast.error("Nhập giờ check-out hoặc chọn hủy check-out.");
    if (!clearCheckOut && checkOutTime && checkOutTime < checkInTime) {
      return toast.error("Giờ check-out phải sau hoặc bằng giờ check-in.");
    }

    setSaving(true);
    try {
      await attendanceService.correct(item.attendanceId, {
        status: "Present",
        checkInAt: combineLocal(item.attendanceDate, checkInTime),
        checkOutAt: !clearCheckOut && checkOutTime ? combineLocal(item.attendanceDate, checkOutTime) : undefined,
        clearCheckOut,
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
          <DialogDescription>Chỉ gia đình của cụ được sửa mới nhận thông báo cập nhật.</DialogDescription>
        </DialogHeader>

        <Label className="flex items-center gap-2 font-normal">
          <Checkbox checked={absent} onCheckedChange={(v) => setAbsent(!!v)} />
          Đánh vắng
        </Label>

        {!absent && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="correct-checkin">Giờ check-in</Label>
              <Input id="correct-checkin" type="time" value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} />
            </div>
            {(hadCheckOut || checkOutTime) && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="correct-checkout">Giờ check-out</Label>
                  <Input
                    id="correct-checkout"
                    type="time"
                    value={checkOutTime}
                    disabled={clearCheckOut}
                    onChange={(e) => setCheckOutTime(e.target.value)}
                  />
                </div>
                <Label className="flex items-center gap-2 font-normal">
                  <Checkbox checked={clearCheckOut} onCheckedChange={(v) => setClearCheckOut(!!v)} />
                  Hủy check-out (cụ vẫn đang có mặt)
                </Label>
              </>
            )}
            {!hadCheckOut && (
              <div className="space-y-1.5">
                <Label htmlFor="correct-checkout-new">Giờ check-out (tuỳ chọn)</Label>
                <Input id="correct-checkout-new" type="time" value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} />
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            Lưu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default CorrectAttendanceDialog;
