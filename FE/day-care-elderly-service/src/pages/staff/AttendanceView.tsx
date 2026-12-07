import React, { useCallback, useEffect, useMemo, useState } from "react";
import attendanceService from "../../services/attendanceService";
import { DROPOFF_STATUS } from "../../services/attendanceService";
import type { AttendanceDetail, AttendanceItem } from "../../services/attendanceService";
import staffAssignmentService from "../../services/staffAssignmentService";
import type { ElderlyInGroup } from "../../services/staffAssignmentService";
import CorrectAttendanceDialog from "./CorrectAttendanceDialog";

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
  if (item.checkOutAt && !item.isCheckOutConfirmed) return "Đã checkout (chưa xác nhận)";
  if (item.checkOutAt && item.isCheckOutConfirmed) {
    if (item.isDropoffConfirmationRequired) {
      if (item.dropoffConfirmStatus === "Pending") return "Chờ gia đình checkout";
      if (item.dropoffConfirmStatus === "Confirmed") return "Gia đình đã checkout";
      return "Tự checkout (quá hạn)";
    }
    return "Đã check-out";
  }
  if (item.hasApprovedShuttle) return "Chờ gia đình checkout (xe đưa đón)";
  return "Đang có mặt";
};

const AttendanceView: React.FC = () => {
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
  const [correctItem, setCorrectItem] = useState<AttendanceItem | null>(null);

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

  const canUndo = (item?: AttendanceItem) => {
    if (!item) return false;
    if (item.checkOutAt && !item.isCheckOutConfirmed) return true;
    if (!item.isCheckInConfirmed) return true;
    return false;
  };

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
    const total = pendingCheckInCount + unmarkedCount;
    if (
      !window.confirm(
        `Chốt sổ điểm danh hôm nay?\n- Sẽ xác nhận ${pendingCheckInCount} bản ghi đang chờ\n- ${unmarkedCount} người chưa điểm danh sẽ được ghi VẮNG\nGửi thông báo gia đình.`,
      )
    )
      return;
    setBatchBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await attendanceService.confirmCheckIn();
      setNotice(res.message || `Đã chốt sổ điểm danh (${total}).`);
      await reload();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không chốt sổ được điểm danh.");
    } finally {
      setBatchBusy(false);
    }
  };

  const confirmCheckOut = async () => {
    if (!window.confirm(`Xác nhận checkout ${pendingCheckOutCount} người và gửi thông báo gia đình?`)) return;
    setBatchBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await attendanceService.confirmCheckOut();
      setNotice(res.message || `Đã xác nhận checkout.`);
      await reload();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không xác nhận được checkout.");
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
            Check-in / Vắng → Chốt sổ điểm danh → Checkout → Xác nhận checkout. NCT đi xe đưa đón: gia đình tự checkout khi về nhà (staff không checkout).
          </p>
        </div>
        <span className="rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-700">
          Hôm nay · {new Date().toLocaleDateString("vi-VN")}
        </span>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}

      <div className="flex flex-wrap gap-2">
        {canFinalizeCheckIn && (
          <button
            disabled={batchBusy}
            onClick={() => void confirmCheckIn()}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Chốt sổ điểm danh
            {unmarkedCount > 0 ? ` (${unmarkedCount} chưa điểm danh → vắng)` : pendingCheckInCount > 0 ? ` (${pendingCheckInCount})` : ""}
          </button>
        )}
        {pendingCheckOutCount > 0 && (
          <button
            disabled={batchBusy}
            onClick={() => void confirmCheckOut()}
            className="rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Xác nhận checkout ({pendingCheckOutCount})
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Được phân công</p>
          <b className="text-2xl">{assigned.length}</b>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Đã điểm danh (xác nhận)</p>
          <b className="text-2xl">{attendance.filter((a) => a.isCheckInConfirmed).length}</b>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Đang có mặt</p>
          <b className="text-2xl">
            {attendance.filter((a) => a.isCheckInConfirmed && a.status === "Present" && !a.checkOutAt).length}
          </b>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b px-4 py-3">
          <h3 className="font-semibold">Danh sách điểm danh trong ngày</h3>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-slate-500">Đang tải…</p>
        ) : assigned.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Không có người cao tuổi được phân công ngày này.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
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
                  const inCheckInPhase = !item || !item.isCheckInConfirmed;
                  // Đã chốt sổ nhưng vắng → cho check-in lại (tới muộn) rồi chốt sổ tiếp
                  const canLateCheckIn = !!item?.isCheckInConfirmed && item.status === "Absent" && !item.checkOutAt;
                  const inCheckOutPhase = !!item?.isCheckInConfirmed && item.status !== "Absent" && !item.isCheckOutConfirmed;
                  const showShuttleCheckout = !!item?.hasApprovedShuttle;

                  return (
                    <tr key={person.elderlyId}>
                      <td className="px-4 py-3 font-medium">
                        {person.fullName}
                        {item?.hasApprovedShuttle && (
                          <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                            SHUTTLE
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">{item?.status === "Absent" ? "Vắng" : time(item?.checkInAt ?? null)}</td>
                      <td className="px-4 py-3">{time(item?.checkOutAt ?? null)}</td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          <div>{statusLabel(item)}</div>
                          {item?.isDropoffConfirmationRequired && item.dropoffConfirmStatus && (
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${DROPOFF_STATUS[item.dropoffConfirmStatus]?.className ?? ""}`}>
                              {DROPOFF_STATUS[item.dropoffConfirmStatus]?.label}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {inCheckInPhase && (
                            <>
                              <button
                                disabled={busy}
                                onClick={() =>
                                  void runRow(person.elderlyId, () => attendanceService.checkIn(person.elderlyId), `Đã check-in ${person.fullName}`)
                                }
                                className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                Check-in
                              </button>
                              <button
                                disabled={busy}
                                onClick={() =>
                                  void runRow(person.elderlyId, () => attendanceService.markAbsent(person.elderlyId), `Đã ghi vắng ${person.fullName}`)
                                }
                                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50"
                              >
                                Vắng
                              </button>
                            </>
                          )}

                          {canLateCheckIn && (
                            <button
                              disabled={busy}
                              onClick={() =>
                                void runRow(
                                  person.elderlyId,
                                  () => attendanceService.checkIn(person.elderlyId),
                                  `Đã mở lại check-in (tới muộn) cho ${person.fullName}. Nhớ chốt sổ lại.`,
                                )
                              }
                              className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              Check-in (tới muộn)
                            </button>
                          )}

                          {inCheckOutPhase && !item.checkOutAt && showShuttleCheckout && (
                            <span className="rounded-md border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800">
                              Chờ gia đình checkout (xe đưa đón)
                            </span>
                          )}

                          {inCheckOutPhase && !item.checkOutAt && !showShuttleCheckout && (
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

                          <button
                            disabled={busy || !canUndo(item)}
                            onClick={() =>
                              void runRow(person.elderlyId, () => attendanceService.undo(person.elderlyId), `Đã hoàn tác ${person.fullName}`)
                            }
                            className="rounded-md border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-40"
                          >
                            Hoàn tác
                          </button>

                          {item?.isCheckInConfirmed && (
                            <button
                              onClick={() => setCorrectItem(item)}
                              className="rounded-md border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800"
                            >
                              Sửa
                            </button>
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

      {canFinalizeCheckIn && assigned.length > 0 && (
        <p className="text-sm text-slate-500">
          Bấm Check-in / Vắng cho từng cụ, rồi nhấn &quot;Chốt sổ điểm danh&quot;. Ai chưa điểm danh khi chốt sổ sẽ được ghi vắng.
          Người vắng tới muộn: bấm Check-in (tới muộn) rồi chốt sổ lại.
        </p>
      )}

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
            {detail.isCheckInConfirmed && (
              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => {
                    setCorrectItem(detail);
                    setDetail(null);
                  }}
                  className="rounded-md border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800"
                >
                  Sửa điểm danh
                </button>
              </div>
            )}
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

      <CorrectAttendanceDialog
        item={correctItem}
        onClose={() => setCorrectItem(null)}
        onDone={() => {
          setNotice(`Đã sửa điểm danh ${correctItem?.elderlyName ?? ""}.`);
          void reload();
        }}
      />
    </div>
  );
};

export default AttendanceView;
