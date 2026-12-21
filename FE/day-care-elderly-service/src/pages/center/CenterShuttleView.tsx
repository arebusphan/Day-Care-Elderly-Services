import { useLiveRefresh } from "../../services/useLiveRefresh";
import React, { useCallback, useEffect, useState } from "react";
import shuttleService, { DIRECTION_LABEL, SHUTTLE_STATUS } from "../../services/shuttleService";
import type { ShuttleRegistration, ShuttleToday } from "../../services/shuttleService";
import { HANDOVER_STATUS } from "../../services/attendanceService";
import type { HandoverConfirmStatus } from "../../services/attendanceService";
import { apiErrorMessage } from "../../lib/apiError";

type Tab = "pending" | "all" | "today";

const ATTENDANCE_LABEL: Record<ShuttleToday["attendanceState"], string> = {
  NotArrived: "Chưa đến trung tâm",
  Present: "Đang ở trung tâm",
  CheckedOut: "Đã rời trung tâm",
};

const handoverBadge = (s: string | null) => {
  if (!s) return <span className="text-slate-400">Chưa ghi</span>;
  const meta = HANDOVER_STATUS[s as HandoverConfirmStatus];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${meta?.className ?? ""}`}>{meta?.label ?? s}</span>;
};

/** Quản lý duyệt đăng ký đưa đón và xem danh sách đưa đón hôm nay */
const CenterShuttleView: React.FC = () => {
  const [tab, setTab] = useState<Tab>("pending");
  const [regs, setRegs] = useState<ShuttleRegistration[]>([]);
  const [today, setToday] = useState<ShuttleToday[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [all, t] = await Promise.all([shuttleService.list(), shuttleService.today()]);
      setRegs(all.data ?? []);
      setToday(t.data ?? []);
    } catch (err) {
      setError(apiErrorMessage(err, "Không tải được dữ liệu đưa đón."));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["attendance"], () => load(true));

  const review = async (r: ShuttleRegistration, approve: boolean) => {
    const note = (notes[r.registrationId] ?? "").trim();
    // Cùng quy tắc với BE: từ chối phải có lý do
    if (!approve && !note) return setError("Vui lòng ghi lý do từ chối để báo gia đình.");
    setBusyId(r.registrationId);
    setError("");
    setNotice("");
    try {
      const res = await shuttleService.review(r.registrationId, approve, note || undefined);
      setNotice(`${r.elderlyName}: ${res.message}`);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "Không cập nhật được đăng ký."));
    } finally {
      setBusyId(null);
    }
  };

  const pending = regs.filter((r) => r.status === "Pending");
  const shown = tab === "pending" ? pending : regs;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Đưa đón</h2>
        <p className="mt-1 text-sm text-slate-500">Duyệt đăng ký đưa đón của gia đình và theo dõi các cụ đi xe hôm nay.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ["pending", `Chờ duyệt (${pending.length})`],
          ["today", `Hôm nay (${today.length})`],
          ["all", `Tất cả đăng ký (${regs.length})`],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === id ? "bg-teal-600 text-white" : "border border-slate-300 bg-white text-slate-700"}`}>
            {label}
          </button>
        ))}
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}

      {loading ? (
        <p className="text-sm text-slate-500">Đang tải…</p>
      ) : tab === "today" ? (
        today.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Hôm nay không có cụ nào đi xe đưa đón.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr><th className="px-4 py-2">Người cao tuổi</th><th className="px-4 py-2">Địa chỉ</th><th className="px-4 py-2">Chiều</th><th className="px-4 py-2">Điểm danh</th><th className="px-4 py-2">Đón sáng</th><th className="px-4 py-2">Trả chiều</th></tr>
              </thead>
              <tbody className="divide-y">
                {today.map((t) => (
                  <tr key={t.registrationId}>
                    <td className="px-4 py-2">
                      <p className="font-medium">{t.elderlyName}</p>
                      {t.contactName && <p className="text-xs text-slate-500">{t.contactName}{t.contactPhone ? ` · ${t.contactPhone}` : ""}</p>}
                    </td>
                    <td className="px-4 py-2 text-slate-700">{t.pickupAddress}{t.notes && <span className="block text-xs text-slate-500">{t.notes}</span>}</td>
                    <td className="px-4 py-2 text-xs">{DIRECTION_LABEL[t.direction]}</td>
                    <td className="px-4 py-2 text-xs">{ATTENDANCE_LABEL[t.attendanceState]}</td>
                    <td className="px-4 py-2">{t.direction === "Dropoff" ? <span className="text-slate-300">—</span> : handoverBadge(t.pickupStatus)}</td>
                    <td className="px-4 py-2">{t.direction === "Pickup" ? <span className="text-slate-300">—</span> : handoverBadge(t.dropoffStatus)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          {tab === "pending" ? "Không có đăng ký nào chờ duyệt." : "Chưa có đăng ký đưa đón nào."}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => (
            <li key={r.registrationId} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{r.elderlyName}</p>
                  <p className="text-xs text-slate-500">
                    Gia đình: {r.requestedByName}{r.requestedByPhone ? ` · ${r.requestedByPhone}` : ""} · gửi {new Date(r.createdAt).toLocaleString("vi-VN")}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${SHUTTLE_STATUS[r.status].className}`}>{SHUTTLE_STATUS[r.status].label}</span>
              </div>
              <p className="mt-2 text-sm text-slate-700">📍 {r.pickupAddress}</p>
              <p className="text-sm text-slate-700">🚐 {DIRECTION_LABEL[r.direction]}</p>
              {(r.hasWheelchair || r.needsBoardingAssistance) && <p className="mt-1 text-xs font-semibold text-teal-700">Hỗ trợ: {[r.hasWheelchair ? "xe lăn" : "", r.needsBoardingAssistance ? "lên / xuống xe" : ""].filter(Boolean).join(" · ")}</p>}
              {r.notes && <p className="text-sm text-slate-600">📝 {r.notes}</p>}
              {r.reviewNote && <p className="mt-1 text-xs text-slate-500">Ghi chú duyệt: {r.reviewNote}{r.reviewedByName ? ` (${r.reviewedByName})` : ""}</p>}
              {r.status === "Pending" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    value={notes[r.registrationId] ?? ""}
                    maxLength={500}
                    onChange={(e) => setNotes((n) => ({ ...n, [r.registrationId]: e.target.value }))}
                    placeholder="Ghi chú cho gia đình (bắt buộc khi từ chối)"
                    className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <button type="button" disabled={busyId === r.registrationId} onClick={() => void review(r, true)} className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Duyệt</button>
                  <button type="button" disabled={busyId === r.registrationId} onClick={() => void review(r, false)} className="rounded-md border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-50">Từ chối</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default CenterShuttleView;
