import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import api from "../../services/api";
import { useLiveRefresh } from "../../services/useLiveRefresh";

type Elder = { elderlyId: number; name: string; type: "Normal" | "Support"; toName?: string | null };
type Absent = { staffId: number; fullName: string; reason: string | null; waiting: Elder[]; covered: Elder[] };
type Staff = { staffId: number; fullName: string; position: string | null; normal: number; support: number };
type Cover = {
  hasPublishedPlan: boolean; canCoordinate: boolean; canTake: boolean; myUserId: number;
  isStaff: boolean; iAmOff: boolean; maxNormal: number; maxSupport: number;
  absent: Absent[] | null; staff: Staff[] | null;
};

const message = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
// Đã biết loại cụ đang giao thì hiện "đang chăm / tối đa", chưa biết thì hiện tổng số cụ
const load = (s: Staff, type?: Elder["type"], max?: number) => {
  if (type) return `đang chăm ${type === "Normal" ? s.normal : s.support}/${max} cụ`;
  const parts = [s.normal ? `${s.normal} Normal` : "", s.support ? `${s.support} Support` : ""].filter(Boolean).join(", ");
  return parts ? `${s.normal + s.support} cụ (${parts})` : "0 cụ";
};

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

/** Ô tìm tên + danh sách chọn một nhân viên */
function StaffPicker({ name, staff, value, onPick, type, max }: {
  name: string; staff: Staff[]; value: number | null; onPick: (id: number) => void; type?: Elder["type"]; max?: number;
}) {
  const [query, setQuery] = useState("");
  const shown = staff.filter((s) => plain(s.fullName).includes(plain(query.trim())));
  return (
    <div className="max-w-md space-y-1">
      <Input placeholder="Tìm nhân viên theo tên" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="max-h-48 overflow-y-auto rounded-md border bg-white">
        {shown.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">Không có nhân viên phù hợp.</p>}
        {shown.map((s) => (
          <label key={s.staffId} className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-slate-50">
            <input type="radio" name={name} checked={value === s.staffId} onChange={() => onPick(s.staffId)} />
            <span className="flex-1">{s.fullName}</span>
            <span className="text-xs text-muted-foreground">{load(s, type, max)}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

export default function StaffCoverView() {
  const [data, setData] = useState<Cover | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [receiver, setReceiver] = useState<number | null>(null);
  const [absentId, setAbsentId] = useState<number | null>(null);
  const [absentReason, setAbsentReason] = useState("");

  const refresh = useCallback(async () => {
    try {
      const res = await api.get("/api/staff-cover");
      setData(res.data?.data ?? null);
    } catch (err) {
      toast.error(message(err, "Không tải được danh sách nghỉ đột xuất."));
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useLiveRefresh(["attendance"], refresh);

  const post = async (url: string, body: unknown, done?: () => void) => {
    setBusy(true);
    try {
      const res = await api.post(url, body);
      toast.success(res.data?.message || "Đã lưu.");
      done?.();
      await refresh();
    } catch (err) {
      toast.error(message(err, "Không thực hiện được."));
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const assign = (toStaffId: number) =>
    post("/api/staff-cover/assign", { elderlyIds: picked, toStaffId }, () => {
      setPicked([]); setReceiver(null);
    });

  if (!data) return <p className="p-6 text-sm text-muted-foreground">Đang tải…</p>;
  const toggle = (ids: number[], on: boolean) =>
    setPicked((old) => (on ? [...new Set([...old, ...ids])] : old.filter((id) => !ids.includes(id))));
  // Mỗi lần giao chỉ một loại nhóm: cụ Normal cho người Normal, cụ Support cho người Support
  const pickedType = (data.absent ?? []).flatMap((a) => a.waiting).find((e) => picked.includes(e.elderlyId))?.type;
  const candidates = !pickedType ? [] : (data.staff ?? []).filter((s) => pickedType === "Normal"
    ? s.support === 0 && s.normal + picked.length <= data.maxNormal
    : s.normal === 0 && s.support + picked.length <= data.maxSupport);
  const maxOfType = pickedType === "Support" ? data.maxSupport : data.maxNormal;
  const canReceive = (id: number | null) => candidates.some((s) => s.staffId === id);

  return (
    <div className="space-y-4">
      {data.isStaff && (
        <Card>
          <CardHeader>
            <CardTitle>Báo nghỉ đột xuất hôm nay</CardTitle>
            <CardDescription>
              Có hiệu lực ngay. Các cụ của bạn sẽ được Điều dưỡng trưởng giao cho người khác. Xin nghỉ báo trước thì dùng đơn nghỉ.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.iAmOff ? (
              <p className="text-sm text-amber-700">Bạn đang được ghi nhận nghỉ hôm nay.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Input className="max-w-md" placeholder="Lý do nghỉ" value={reason} onChange={(e) => setReason(e.target.value)} />
                <Button variant="destructive" disabled={busy || !reason.trim()}
                  onClick={() => window.confirm("Báo nghỉ ngay hôm nay? Bạn sẽ không ghi nhật ký được nữa.") &&
                    post("/api/staff-cover/absent", { reason }, () => setReason(""))}>
                  Báo nghỉ
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {data.canCoordinate && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Cụ cần phân công</CardTitle>
              <CardDescription>
                Mỗi nhân viên một loại nhóm: Normal tối đa {data.maxNormal}, Support tối đa {data.maxSupport}. Không giao khác loại hoặc quá số này.
              </CardDescription>
              <CardAction>
                <Button variant="outline" onClick={refresh}>Tải lại</Button>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-4">
              {!data.hasPublishedPlan && <p className="text-sm text-muted-foreground">Hôm nay chưa có lịch phân công được công bố.</p>}
              {(data.absent ?? []).length === 0 && <p className="text-sm text-muted-foreground">Không có ai nghỉ cần phân công lại.</p>}
              {(data.absent ?? []).map((a) => (
                <div key={a.staffId} className="rounded-lg border p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">{a.fullName}</p>
                      <p className="text-xs text-muted-foreground">{a.reason}</p>
                    </div>
                    <Button variant="outline" size="sm" disabled={busy}
                      onClick={() => window.confirm(`${a.fullName} đi làm lại và nhận lại cụ?`) && post("/api/staff-cover/return", { staffId: a.staffId })}>
                      Đi làm lại · trả cụ
                    </Button>
                  </div>
                  {(["Normal", "Support"] as const).map((type) => {
                    const group = a.waiting.filter((e) => e.type === type);
                    const locked = !!pickedType && pickedType !== type;
                    return group.length === 0 ? null : (
                      <div key={type} className={`space-y-1${locked ? " opacity-50" : ""}`}>
                        <label className="flex items-center gap-2 text-sm font-medium">
                          <input type="checkbox" disabled={locked} checked={group.every((e) => picked.includes(e.elderlyId))}
                            onChange={(ev) => toggle(group.map((x) => x.elderlyId), ev.target.checked)} />
                          Chọn cả nhóm {type} ({group.length} cụ chờ)
                        </label>
                        {group.map((e) => (
                          <label key={e.elderlyId} className="flex items-center gap-2 text-sm pl-5">
                            <input type="checkbox" disabled={locked} checked={picked.includes(e.elderlyId)}
                              onChange={(ev) => toggle([e.elderlyId], ev.target.checked)} />
                            {e.name} <Badge variant="outline">{e.type}</Badge>
                          </label>
                        ))}
                      </div>
                    );
                  })}
                  {a.covered.map((e) => (
                    <p key={e.elderlyId} className="text-sm text-muted-foreground pl-5">{e.name} → {e.toName}</p>
                  ))}
                </div>
              ))}

              {picked.length > 0 && (
                <div className="rounded-lg bg-slate-50 p-3 space-y-2">
                  <p className="text-sm font-medium">Đã chọn {picked.length} cụ {pickedType}</p>
                  {data.canTake && (canReceive(data.myUserId)
                    ? <Button disabled={busy} onClick={() => assign(data.myUserId)}>Tôi nhận</Button>
                    : <p className="text-sm text-amber-700">Bạn không nhận được: đang chăm nhóm khác loại hoặc đã đủ chỗ.</p>)}
                  <p className="text-sm text-muted-foreground">Giao cho ({candidates.length} người đi làm hôm nay nhận được, ít cụ xếp trước):</p>
                  <StaffPicker name="receiver" type={pickedType} max={maxOfType} staff={candidates} value={receiver} onPick={setReceiver} />
                  <Button variant="outline" disabled={busy || !canReceive(receiver)} onClick={() => assign(receiver!)}>Giao</Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Báo nghỉ hộ nhân viên</CardTitle>
              <CardDescription>Dùng khi nhân viên gọi điện báo nghỉ.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <StaffPicker name="absent" staff={data.staff ?? []} value={absentId} onPick={setAbsentId} />
                <div className="flex flex-wrap gap-2">
                  <Input className="max-w-sm" placeholder="Lý do nghỉ" value={absentReason} onChange={(e) => setAbsentReason(e.target.value)} />
                  <Button variant="destructive" disabled={busy || !absentId || !absentReason.trim()}
                    onClick={() => window.confirm(`Ghi nhận ${data.staff?.find((s) => s.staffId === absentId)?.fullName} nghỉ ngay hôm nay?`) &&
                      post("/api/staff-cover/absent", { staffId: absentId, reason: absentReason }, () => { setAbsentId(null); setAbsentReason(""); })}>
                    Ghi nhận nghỉ
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
