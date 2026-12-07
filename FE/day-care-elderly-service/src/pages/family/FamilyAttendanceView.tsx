import React, { useCallback, useEffect, useState } from "react";
import elderlyService from "../../services/elderlyService";
import type { ElderlyProfileDto } from "../../types/elderly";
import attendanceService from "../../services/attendanceService";
import { HANDOVER_DIRECTION_LABEL, HANDOVER_STATUS } from "../../services/attendanceService";
import type { AttendanceItem, HomeHandover } from "../../services/attendanceService";
import PickupAbsencePanel from "./PickupAbsencePanel";
import FamilyShuttlePanel from "./FamilyShuttlePanel";

/** BR-HO-02..05: gia đình xác nhận đã giao / đã nhận cụ; quá hạn hệ thống tự xác nhận, vẫn báo sai được trong ngày */
const HandoverCard: React.FC<{ handover: HomeHandover; onChanged: (message: string) => void; onError: (message: string) => void }> = ({ handover, onChanged, onError }) => {
  const [disputing, setDisputing] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const status = HANDOVER_STATUS[handover.confirmStatus];
  const isPickup = handover.direction === "Pickup";
  const canConfirm = handover.confirmStatus === "Pending";
  const canDispute = handover.confirmStatus === "Pending" || handover.confirmStatus === "AutoConfirmed";

  const send = async (agree: boolean) => {
    if (!agree && !reason.trim()) return onError("Vui lòng ghi rõ lý do báo sai.");
    setBusy(true);
    try {
      const res = await attendanceService.confirmHomeHandover(handover.handoverId, agree, agree ? undefined : reason.trim());
      setDisputing(false); setReason("");
      onChanged(res.message || "Đã gửi phản hồi.");
    } catch (err: any) { onError(err?.response?.data?.message || "Không gửi được phản hồi."); }
    finally { setBusy(false); }
  };

  return <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-semibold text-slate-800">{isPickup ? "🚐" : "🏠"} {HANDOVER_DIRECTION_LABEL[handover.direction]} lúc {formatTime(handover.handedAt)}</p>
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>{status.label}</span>
    </div>
    <p className="mt-1 text-xs text-slate-600">Nhân viên: {handover.handledByName}{handover.notes ? ` · ${handover.notes}` : ""}</p>
    {canConfirm && <p className="mt-1 text-xs text-amber-700">Vui lòng phản hồi trước {formatTime(handover.confirmDeadline)}, sau đó hệ thống tự xác nhận.</p>}
    {handover.disputeReason && <p className="mt-1 text-xs text-rose-700">Lý do báo sai: {handover.disputeReason}</p>}
    {(canConfirm || canDispute) && !disputing && <div className="mt-2 flex flex-wrap gap-2">
      {canConfirm && <button disabled={busy} onClick={() => void send(true)} className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{isPickup ? "Xác nhận đã giao cụ" : "Xác nhận đã nhận cụ"}</button>}
      <button disabled={busy} onClick={() => setDisputing(true)} className="rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-50">Báo sai</button>
    </div>}
    {disputing && <div className="mt-2 space-y-2">
      <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: chưa thấy cụ về đến nhà, sai giờ…" className="w-full rounded-md border border-slate-300 p-2 text-sm" />
      <div className="flex gap-2">
        <button disabled={busy} onClick={() => void send(false)} className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Gửi báo sai</button>
        <button disabled={busy} onClick={() => { setDisputing(false); setReason(""); }} className="rounded-md border px-3 py-1.5 text-xs">Hủy</button>
      </div>
    </div>}
  </div>;
};

const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const formatTime = (value?: string | null) => value
  ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
  : "—";

const DropoffConfirmCard: React.FC<{
  record: AttendanceItem;
  onConfirmed: () => void;
  onError: (message: string) => void;
}> = ({ record, onConfirmed, onError }) => {
  const [busy, setBusy] = useState(false);

  const status = record.dropoffConfirmStatus;
  const canConfirm = status === "Pending";

  const send = async () => {
    if (!canConfirm || busy) return;
    setBusy(true);
    try {
      await attendanceService.confirmDropoff(record.attendanceId, true);
      onConfirmed();
    } catch (err: any) {
      onError(err?.response?.data?.message || "Không xác nhận được.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">🏠 Trả về nhà</p>
        {status && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              HANDOVER_STATUS[status as "Pending" | "Confirmed" | "AutoConfirmed"].className
            }`}
          >
            {HANDOVER_STATUS[status as "Pending" | "Confirmed" | "AutoConfirmed"].label}
          </span>
        )}
      </div>

      {status === "Pending" && (
        <p className="mt-1 text-xs text-amber-800">
          Vui lòng xác nhận trước {formatTime(record.dropoffConfirmDeadline)}, sau đó hệ thống tự
          xác nhận.
        </p>
      )}

      {status === "Confirmed" && (
        <p className="mt-1 text-xs text-teal-800">
          Gia đình đã xác nhận lúc {formatTime(record.dropoffConfirmedAt)}.
        </p>
      )}

      {status === "AutoConfirmed" && (
        <p className="mt-1 text-xs text-slate-700">Hệ thống tự xác nhận do quá hạn.</p>
      )}

      {canConfirm && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            disabled={busy}
            onClick={() => void send()}
            className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            Xác nhận đã nhận cụ về nhà
          </button>
        </div>
      )}
    </div>
  );
};

const FamilyAttendanceView: React.FC = () => {
  const [profiles, setProfiles] = useState<ElderlyProfileDto[]>([]);
  const [records, setRecords] = useState<AttendanceItem[]>([]);
  const [handovers, setHandovers] = useState<HomeHandover[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [elderlyResponse, attendanceList, handoverList] = await Promise.all([
        elderlyService.getMyElderlyProfiles(),
        attendanceService.getByDate(localDate()),
        attendanceService.getMyHomeHandovers(localDate()).catch(() => [] as HomeHandover[]),
      ]);
      setProfiles(elderlyResponse.data ?? []);
      setRecords(attendanceList);
      setHandovers(handoverList);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không tải được thông tin điểm danh.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  // Cập nhật mỗi phút để thấy lượt bàn giao mới và trạng thái tự xác nhận
  useEffect(() => {
    const timer = window.setInterval(() => void reload(true), 60_000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const recordByElderly = new Map(records.map((record) => [record.elderlyId, record]));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Điểm danh người thân</h2>
          <p className="mt-1 text-sm text-slate-500">Theo dõi thời gian đến và rời trung tâm của người thân.</p>
        </div>
        <span className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">Hôm nay · {new Date().toLocaleDateString("vi-VN")}</span>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3"><h3 className="font-semibold text-slate-800">Danh sách điểm danh</h3><p className="mt-1 text-xs text-slate-500">Trạng thái và thời gian được cập nhật từ trung tâm.</p></div>
        {loading ? <p className="p-6 text-sm text-slate-500">Đang tải dữ liệu…</p> : profiles.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Bạn chưa có hồ sơ người thân liên kết.</p> : (
          <div className="divide-y divide-slate-100">
            {profiles.map((elderly) => {
              const record = recordByElderly.get(elderly.elderlyId);
              const checkedOut = Boolean(record?.checkOutAt);
              return <article key={elderly.elderlyId} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h4 className="font-semibold text-slate-900">{elderly.fullName}</h4><p className="mt-1 text-sm text-slate-500">{elderly.centerName || "Trung tâm chăm sóc"}{elderly.relationship ? ` · ${elderly.relationship}` : ""}</p></div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${!record ? "bg-slate-100 text-slate-600" : checkedOut ? "bg-blue-50 text-blue-700" : "bg-teal-50 text-teal-700"}`}>{!record ? "Chưa check-in" : checkedOut ? (record?.isDropoffConfirmationRequired ? (record.dropoffConfirmStatus === "Pending" ? "Chờ gia đình xác nhận" : record.dropoffConfirmStatus === "Confirmed" ? "Gia đình đã xác nhận" : "Tự xác nhận (quá hạn)") : "Đã check-out") : "Đang ở trung tâm"}</span>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Giờ đến</p><p className="mt-1 text-sm font-semibold">{formatTime(record?.checkInAt)}</p></div>
                  <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Giờ rời trung tâm</p><p className="mt-1 text-sm font-semibold">{formatTime(record?.checkOutAt)}</p></div>
                </div>
                {handovers.some((h) => h.elderlyId === elderly.elderlyId) && <div className="mt-3 space-y-2">
                  {handovers.filter((h) => h.elderlyId === elderly.elderlyId).map((h) => (
                    <HandoverCard key={h.handoverId} handover={h}
                      onChanged={(message) => { setNotice(message); void reload(true); }}
                      onError={(message) => { setNotice(""); setError(message); }} />
                  ))}
                </div>}

                {record?.isDropoffConfirmationRequired && record.checkOutAt && (
                  <DropoffConfirmCard
                    record={record}
                    onConfirmed={() => { setNotice("Cảm ơn bạn đã xác nhận đã về nhà."); void reload(true); }}
                    onError={(message) => { setNotice(""); setError(message); }}
                  />
                )}
              </article>;
            })}
          </div>
        )}
      </section>

      {/* BR-30 người được đón + SR-32 báo vắng */}
      {!loading && <FamilyShuttlePanel elderly={profiles.map((p) => ({ elderlyId: p.elderlyId, fullName: p.fullName, address: p.address }))} />}

      {!loading && <PickupAbsencePanel elderly={profiles.map((p) => ({ elderlyId: p.elderlyId, fullName: p.fullName }))} />}
    </div>
  );
};

export default FamilyAttendanceView;
