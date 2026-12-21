import { useLiveRefresh } from "../../services/useLiveRefresh";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import elderlyService from "../../services/elderlyService";
import type { ElderlyProfileDto } from "../../types/elderly";
import attendanceService from "../../services/attendanceService";
import { DROPOFF_STATUS } from "../../services/attendanceService";
import type { AttendanceItem } from "../../services/attendanceService";
import PickupAbsencePanel from "./PickupAbsencePanel";

const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const formatTime = (value?: string | null) =>
  value ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "—";

const FamilyAttendanceView: React.FC = () => {
  const [profiles, setProfiles] = useState<ElderlyProfileDto[]>([]);
  const [records, setRecords] = useState<AttendanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [elderlyResponse, attendanceList] = await Promise.all([
        elderlyService.getMyElderlyProfiles(),
        attendanceService.getByDate(localDate()),
      ]);
      setProfiles(elderlyResponse.data ?? []);
      setRecords(attendanceList);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không tải được thông tin điểm danh.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);
  useLiveRefresh(["attendance"], () => reload(true));

  useEffect(() => {
    const timer = window.setInterval(() => void reload(true), 60_000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const recordByElderly = useMemo(() => new Map(records.map((r) => [r.elderlyId, r])), [records]);

  /** Section xe đưa đón: staff đã lên xe → gia đình xác nhận về nhà. */
  const shuttleSectionItems = useMemo(
    () =>
      records.filter(
        (r) =>
          r.hasApprovedShuttle &&
          r.isCheckInConfirmed &&
          r.status !== "Absent" &&
          (r.isDropoffConfirmationRequired || !!r.checkOutAt || r.status === "Present"),
      ),
    [records],
  );

  const confirmHome = async (record: AttendanceItem) => {
    if (!window.confirm(`Xác nhận ${record.elderlyName} đã về nhà?`)) return;
    setBusyId(record.attendanceId);
    setError("");
    try {
      if (record.checkOutAt && record.isDropoffConfirmationRequired) {
        await attendanceService.confirmDropoff(record.attendanceId, true);
      } else {
        await attendanceService.familyShuttleCheckOut(record.elderlyId);
      }
      setNotice(`Đã xác nhận ${record.elderlyName} về nhà.`);
      await reload(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không xác nhận được.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Điểm danh người thân</h2>
          <p className="mt-1 text-sm text-slate-500">
            Theo dõi giờ đến / rời trung tâm. Người đi xe đưa đón: gia đình tự checkout khi cụ về nhà.
          </p>
        </div>
        <span className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">
          Hôm nay · {new Date().toLocaleDateString("vi-VN")}
        </span>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="font-semibold text-slate-800">Danh sách điểm danh</h3>
          <p className="mt-1 text-xs text-slate-500">Cập nhật sau khi nhân viên chốt sổ điểm danh / checkout.</p>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Đang tải dữ liệu…</p>
        ) : profiles.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Bạn chưa có hồ sơ người thân liên kết.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {profiles.map((elderly) => {
              const record = recordByElderly.get(elderly.elderlyId);
              const checkedOut = Boolean(record?.checkOutAt && record.isCheckOutConfirmed);
              const badge = !record
                ? { text: "Chưa điểm danh", className: "bg-slate-100 text-slate-600" }
                : record.status === "Absent"
                  ? { text: "Vắng mặt", className: "bg-rose-50 text-rose-700" }
                  : checkedOut
                    ? { text: "Đã check-out", className: "bg-blue-50 text-blue-700" }
                    : { text: "Đang ở trung tâm", className: "bg-teal-50 text-teal-700" };

              return (
                <article key={elderly.elderlyId} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-semibold text-slate-900">{elderly.fullName}</h4>
                      <p className="mt-1 text-sm text-slate-500">
                        {elderly.centerName || "Trung tâm chăm sóc"}
                        {elderly.relationship ? ` · ${elderly.relationship}` : ""}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>{badge.text}</span>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Giờ đến</p>
                      <p className="mt-1 text-sm font-semibold">
                        {record?.status === "Absent" ? "Vắng" : formatTime(record?.checkInAt)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Giờ rời trung tâm</p>
                      <p className="mt-1 text-sm font-semibold">{formatTime(record?.checkOutAt)}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Chỉ hiện với gia đình có NCT đăng ký SHUTTLE */}
      {!loading && shuttleSectionItems.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-sky-200 bg-white">
          <div className="border-b border-sky-100 bg-sky-50/70 px-4 py-3">
            <h3 className="font-semibold text-slate-900">Xe đưa đón — xác nhận về nhà</h3>
            <p className="mt-1 text-xs text-slate-600">
              Khi staff ghi nhận cụ đã lên xe và chốt sổ, bạn nhận thông báo. Bấm xác nhận khi cụ về đến nhà (tự xác nhận sau 21:00 nếu quên).
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {shuttleSectionItems.map((record) => {
              const stillAtCenter = record.status === "Present" && !record.checkOutAt;
              const needHomeConfirm =
                !!record.checkOutAt &&
                record.isDropoffConfirmationRequired &&
                record.dropoffConfirmStatus === "Pending";
              const status = record.dropoffConfirmStatus;
              const meta = status
                ? DROPOFF_STATUS[status]
                : stillAtCenter
                  ? { label: "Đang ở trung tâm", className: "bg-slate-100 text-slate-600" }
                  : null;

              return (
                <article key={record.attendanceId} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-semibold text-slate-900">{record.elderlyName}</h4>
                      <p className="mt-1 text-sm text-slate-500">
                        {stillAtCenter
                          ? `Đang ở trung tâm · check-in ${formatTime(record.checkInAt)}`
                          : `Đã lên xe lúc ${formatTime(record.checkOutAt)}`}
                      </p>
                    </div>
                    {meta && (
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${meta.className}`}>{meta.label}</span>
                    )}
                  </div>

                  {(needHomeConfirm || stillAtCenter) && (
                    <button
                      disabled={busyId === record.attendanceId}
                      onClick={() => void confirmHome(record)}
                      className="mt-3 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Đã về nhà
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {!loading && <PickupAbsencePanel elderly={profiles.map((p) => ({ elderlyId: p.elderlyId, fullName: p.fullName }))} />}
    </div>
  );
};

export default FamilyAttendanceView;
