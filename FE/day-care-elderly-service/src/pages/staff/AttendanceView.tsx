import React, { useCallback, useEffect, useMemo, useState } from "react";
import attendanceService from "../../services/attendanceService";
import { DROPOFF_STATUS } from "../../services/attendanceService";
import type { AttendanceDetail, AttendanceItem } from "../../services/attendanceService";
import staffAssignmentService from "../../services/staffAssignmentService";
import type { ElderlyInGroup } from "../../services/staffAssignmentService";
type TabKey = "checkin" | "checkout";

const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const time = (value: string | null) =>
  value ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "—";

const statusLabel = (item?: AttendanceItem) => {
  if (!item) return "Chưa điểm danh";
  if (!item.isCheckInConfirmed) return item.status === "Absent" ? "Vắng (chưa xác nhận)" : "Có mặt (chưa xác nhận)";
  if (item.status === "Absent") return "Vắng";
  if (item.checkOutAt && !item.isCheckOutConfirmed) {
    return item.isDropoffConfirmationRequired || item.hasApprovedShuttle
      ? "Đã lên xe (chưa xác nhận)"
      : "Đã checkout (chưa xác nhận)";
  }
  if (item.checkOutAt && item.isCheckOutConfirmed) {
    if (item.isDropoffConfirmationRequired) {
      if (item.dropoffConfirmStatus === "Pending") return "Đã lên xe · chờ về nhà";
      if (item.dropoffConfirmStatus === "Confirmed") return "Gia đình đã xác nhận về nhà";
      return "Tự xác nhận về nhà (quá hạn)";
    }
    return "Đã check-out";
  }
  return "Đang có mặt";
};

const AttendanceView: React.FC = () => {
  const [tab, setTab] = useState<TabKey>("checkin");
  const [attendance, setAttendance] = useState<AttendanceItem[]>([]);
  const [assigned, setAssigned] = useState<ElderlyInGroup[]>([]);
  const [history, setHistory] = useState<AttendanceItem[]>([]);
  const [detail, setDetail] = useState<AttendanceDetail | null>(null);
  const [historyPerson, setHistoryPerson] = useState<ElderlyInGroup | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [all, group] = await Promise.all([
        attendanceService.getByDate(localDate()),
        staffAssignmentService.getMyCareGroup(localDate()),
      ]);
      const people = group.data?.elderlyList ?? [];
      const mine = new Set(people.map((p) => p.elderlyId));
      setAttendance(all.filter((x) => mine.has(x.elderlyId)));
      setAssigned(people);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không tải được danh sách điểm danh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const byElderly = useMemo(() => new Map(attendance.map((item) => [item.elderlyId, item])), [attendance]);

  const pendingCheckInCount = attendance.filter((a) => !a.isCheckInConfirmed).length;
  const unmarkedCount = assigned.filter((p) => !byElderly.has(p.elderlyId)).length;
  const canFinalizeCheckIn = pendingCheckInCount > 0 || unmarkedCount > 0;
  const pendingCheckOutCount = attendance.filter((a) => a.checkOutAt && !a.isCheckOutConfirmed).length;
  const presentCount = attendance.filter((a) => a.isCheckInConfirmed && a.status === "Present" && !a.checkOutAt).length;
  const confirmedCount = attendance.filter((a) => a.isCheckInConfirmed).length;
  const confirmedCheckOutCount = attendance.filter((a) => a.checkOutAt && a.isCheckOutConfirmed).length;
  const canFinalizeCheckOut = pendingCheckOutCount > 0;

  const runRow = async (elderlyId: number, action: () => Promise<unknown>, okMsg: string) => {
    setBusyId(elderlyId);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(okMsg);
      await reload();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Thao tác thất bại.");
    } finally {
      setBusyId(null);
    }
  };

  const confirmCheckIn = async () => {
    if (!window.confirm("Xác nhận chốt sổ điểm danh hôm nay? Người chưa điểm danh sẽ được ghi vắng và gửi thông báo gia đình.")) return;
    setBatchBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await attendanceService.confirmCheckIn();
      setNotice(res.message || "Đã chốt sổ điểm danh.");
      await reload();
      setTab("checkout");
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không chốt sổ được điểm danh.");
    } finally {
      setBatchBusy(false);
    }
  };

  const confirmCheckOut = async () => {
    if (!window.confirm("Xác nhận chốt sổ checkout hôm nay? Hệ thống sẽ gửi thông báo gia đình.")) return;
    setBatchBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await attendanceService.confirmCheckOut();
      setNotice(res.message || `Đã chốt sổ checkout.`);
      await reload();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không chốt sổ được checkout.");
    } finally {
      setBatchBusy(false);
    }
  };

  const reopenCheckOut = async () => {
    if (!window.confirm("Mở lại checkout để sửa? Bạn sẽ chỉnh Checkout / Đã lên xe rồi chốt sổ lại (gửi lại thông báo).")) return;
    setBatchBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await attendanceService.reopenCheckOut();
      setNotice(res.message || "Đã mở lại checkout để sửa.");
      await reload();
      setTab("checkout");
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không mở lại được checkout.");
    } finally {
      setBatchBusy(false);
    }
  };

  const reopenCheckIn = async () => {
    if (!window.confirm("Mở lại điểm danh để sửa? Bạn sẽ chỉnh Check-in / Vắng rồi chốt sổ lại (gửi lại thông báo).")) return;
    setBatchBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await attendanceService.reopenCheckIn();
      setNotice(res.message || "Đã mở lại điểm danh để sửa.");
      await reload();
      setTab("checkin");
    } catch (err: any) {
      const status = err?.response?.status;
      const msg = err?.response?.data?.message;
      setError(
        msg ||
          (status === 404
            ? "API mở lại điểm danh chưa có trên server — hãy restart backend rồi thử lại."
            : "Không mở lại được điểm danh."),
      );
    } finally {
      setBatchBusy(false);
    }
  };

  const openHistory = async (person: ElderlyInGroup) => {
    setHistoryPerson(person);
    setHistory([]);
    try {
      setHistory(await attendanceService.getHistory(person.elderlyId));
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không tải được lịch sử điểm danh.");
    }
  };

  const openDetail = async (item: AttendanceItem) => {
    try {
      setDetail(await attendanceService.getDetail(item.attendanceId));
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không tải được chi tiết điểm danh.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Điểm danh người cao tuổi</h2>
          <p className="mt-1 text-sm text-slate-500">
            Tab Check-in để điểm danh; tab Checkout để cho về. NCT có xe đưa đón: bấm &quot;Đã lên xe&quot;, chốt sổ vẫn gửi thông báo gia đình.
          </p>
        </div>
        <span className="rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-700">
          Hôm nay · {new Date().toLocaleDateString("vi-VN")}
        </span>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Được phân công</p>
          <b className="text-2xl">{assigned.length}</b>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Đã điểm danh (xác nhận)</p>
          <b className="text-2xl">{confirmedCount}</b>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Đang có mặt</p>
          <b className="text-2xl">{presentCount}</b>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("checkin")}
          className={`rounded-md border-2 px-3 py-1.5 text-sm font-bold transition ${
            tab === "checkin"
              ? "border-teal-500 bg-teal-50 text-teal-700"
              : "border-teal-300 bg-white text-teal-600 hover:bg-teal-50"
          }`}
        >
          Check-in
          {canFinalizeCheckIn ? ` · ${pendingCheckInCount + unmarkedCount}` : ""}
        </button>
        <button
          type="button"
          onClick={() => setTab("checkout")}
          className={`rounded-md border-2 px-3 py-1.5 text-sm font-bold transition ${
            tab === "checkout"
              ? "border-amber-500 bg-amber-50 text-amber-700"
              : "border-amber-300 bg-white text-amber-600 hover:bg-amber-50"
          }`}
        >
          Checkout
          {pendingCheckOutCount > 0 ? ` · ${pendingCheckOutCount}` : presentCount > 0 ? ` · ${presentCount}` : ""}
        </button>
      </div>

      {tab === "checkin" && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            disabled={batchBusy || !canFinalizeCheckIn}
            onClick={() => void confirmCheckIn()}
            className={
              canFinalizeCheckIn
                ? "rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                : "rounded-md bg-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 cursor-default"
            }
          >
            {canFinalizeCheckIn
              ? `Chốt sổ điểm danh${unmarkedCount > 0 ? ` (${unmarkedCount} chưa điểm danh → vắng)` : pendingCheckInCount > 0 ? ` (${pendingCheckInCount})` : ""}`
              : "Đã chốt sổ điểm danh"}
          </button>
          {!canFinalizeCheckIn && confirmedCount > 0 && (
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void reopenCheckIn()}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
            >
              Sửa
            </button>
          )}
          <p className="text-sm text-slate-500">
            {canFinalizeCheckIn
              ? "Bấm Check-in / Vắng (đổi qua lại được). Ai chưa điểm danh khi chốt sổ sẽ được ghi vắng."
              : "Đã chốt sổ. Bấm Sửa để chỉnh lại; chốt sổ lại chỉ gửi thông báo cho người đổi trạng thái."}
          </p>
        </div>
      )}

      {tab === "checkout" && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            disabled={batchBusy || !canFinalizeCheckOut}
            onClick={() => void confirmCheckOut()}
            className={
              canFinalizeCheckOut
                ? "rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                : "rounded-md bg-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 cursor-default"
            }
          >
            {canFinalizeCheckOut
              ? `Chốt sổ checkout (${pendingCheckOutCount})`
              : "Đã chốt sổ checkout"}
          </button>
          {!canFinalizeCheckOut && confirmedCheckOutCount > 0 && (
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void reopenCheckOut()}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
            >
              Sửa
            </button>
          )}
          <p className="text-sm text-slate-500">
            {canFinalizeCheckOut
              ? "Bấm Checkout / Đã lên xe cho từng cụ (có mặt), rồi chốt sổ để gửi thông báo gia đình."
              : confirmedCheckOutCount > 0
                ? "Đã chốt sổ. Bấm Sửa để chỉnh lại; chốt sổ lại chỉ gửi thông báo cho người đổi trạng thái."
                : "Chưa có ai checkout. NCT có mặt: bấm Checkout hoặc Đã lên xe (xe đưa đón)."}
          </p>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b px-4 py-3">
          <h3 className="font-semibold">{tab === "checkin" ? "Điểm danh vào (Check-in)" : "Điểm danh ra (Checkout)"}</h3>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-slate-500">Đang tải…</p>
        ) : assigned.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Không có người cao tuổi được phân công ngày này.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Người cao tuổi</th>
                  <th className="px-4 py-3">Check-in</th>
                  <th className="px-4 py-3">Check-out</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {assigned.map((person) => {
                  const item = byElderly.get(person.elderlyId);
                  const busy = busyId === person.elderlyId;
                  const markedPresent = !!item && !item.isCheckInConfirmed && item.status !== "Absent";
                  const markedAbsent = !!item && !item.isCheckInConfirmed && item.status === "Absent";
                  const canCheckInActions = !item || !item.isCheckInConfirmed;
                  const canCheckout =
                    !!item?.isCheckInConfirmed && item.status !== "Absent" && !item.isCheckOutConfirmed && !item.checkOutAt;
                  const showShuttleCheckout = !!item?.hasApprovedShuttle;

                  return (
                    <tr key={person.elderlyId}>
                      <td className="px-4 py-3 font-medium">
                        {person.fullName}
                        {item?.hasApprovedShuttle && (
                          <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                            Xe đưa đón
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">{item?.status === "Absent" ? "Vắng" : time(item?.checkInAt ?? null)}</td>
                      <td className="px-4 py-3">{time(item?.checkOutAt ?? null)}</td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          <div>{statusLabel(item)}</div>
                          {item?.isDropoffConfirmationRequired && item.dropoffConfirmStatus && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${DROPOFF_STATUS[item.dropoffConfirmStatus]?.className ?? ""}`}
                            >
                              {DROPOFF_STATUS[item.dropoffConfirmStatus]?.label}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {tab === "checkin" && canCheckInActions && (
                            <>
                              <button
                                disabled={busy || markedPresent}
                                onClick={() =>
                                  void runRow(person.elderlyId, () => attendanceService.checkIn(person.elderlyId), `Đã check-in ${person.fullName}`)
                                }
                                className={
                                  markedPresent
                                    ? "rounded-md bg-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-default"
                                    : "rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                                }
                              >
                                Check-in
                              </button>
                              <button
                                disabled={busy || markedAbsent}
                                onClick={() =>
                                  void runRow(person.elderlyId, () => attendanceService.markAbsent(person.elderlyId), `Đã ghi vắng ${person.fullName}`)
                                }
                                className={
                                  markedAbsent
                                    ? "rounded-md bg-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-default"
                                    : "rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                                }
                              >
                                Vắng
                              </button>
                            </>
                          )}

                          {tab === "checkin" && item?.isCheckInConfirmed && (
                            <span className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
                              Đã chốt sổ
                            </span>
                          )}

                          {tab === "checkout" && canCheckout && showShuttleCheckout && (
                            <button
                              disabled={busy}
                              onClick={() =>
                                void runRow(
                                  person.elderlyId,
                                  () => attendanceService.checkOut(person.elderlyId, true),
                                  `Đã lên xe · ${person.fullName}`,
                                )
                              }
                              className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              Đã lên xe
                            </button>
                          )}

                          {tab === "checkout" && canCheckout && !showShuttleCheckout && (
                            <button
                              disabled={busy}
                              onClick={() =>
                                void runRow(
                                  person.elderlyId,
                                  () => attendanceService.checkOut(person.elderlyId, false),
                                  `Đã checkout ${person.fullName}`,
                                )
                              }
                              className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              Checkout
                            </button>
                          )}

                          {tab === "checkout" && item?.checkOutAt && !item.isCheckOutConfirmed && (
                            <span className="rounded-md bg-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600">
                              {item.isDropoffConfirmationRequired || item.hasApprovedShuttle ? "Đã lên xe" : "Đã checkout"}
                            </span>
                          )}

                          {tab === "checkout" && item?.isCheckOutConfirmed && (
                            <span className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
                              Đã chốt sổ
                            </span>
                          )}

                          {tab === "checkout" && item?.isCheckInConfirmed && item.status === "Absent" && (
                            <span className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-500">
                              Vắng — không checkout
                            </span>
                          )}

                          {tab === "checkout" && (!item || !item.isCheckInConfirmed) && (
                            <span className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-500">
                              Chưa chốt sổ check-in
                            </span>
                          )}

                          <button onClick={() => void openHistory(person)} className="rounded-md border px-3 py-1.5 text-xs">
                            Lịch sử
                          </button>

                          {item && (
                            <button onClick={() => void openDetail(item)} className="rounded-md border px-3 py-1.5 text-xs">
                              Chi tiết
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDetail(null);
          }}
        >
          <section className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
            <div className="flex justify-between">
              <h3 className="text-lg font-bold">Chi tiết · {detail.elderlyName}</h3>
              <button onClick={() => setDetail(null)} aria-label="Đóng">
                ✕
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <dt>Ngày</dt>
              <dd>{detail.attendanceDate}</dd>
              <dt>Check-in</dt>
              <dd>{time(detail.checkInAt)}</dd>
              <dt>Check-out</dt>
              <dd>{time(detail.checkOutAt)}</dd>
              <dt>Trạng thái</dt>
              <dd>{statusLabel(detail)}</dd>
            </dl>
          </section>
        </div>
      )}

      {historyPerson && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHistoryPerson(null);
          }}
        >
          <section className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
            <div className="flex justify-between">
              <h3 className="text-lg font-bold">Lịch sử · {historyPerson.fullName}</h3>
              <button onClick={() => setHistoryPerson(null)} aria-label="Đóng">
                ✕
              </button>
            </div>
            {history.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">Chưa có lịch sử điểm danh.</p>
            ) : (
              <ul className="mt-4 divide-y">
                {history.map((item) => (
                  <li key={item.attendanceId} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                    <span>{new Date(`${item.attendanceDate}T00:00:00`).toLocaleDateString("vi-VN")}</span>
                    <span>
                      {item.status === "Absent" ? "Vắng" : `Vào ${time(item.checkInAt)} · Ra ${time(item.checkOutAt)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

    </div>
  );
};

export default AttendanceView;
