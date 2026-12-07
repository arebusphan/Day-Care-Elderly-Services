import React, { useCallback, useEffect, useState } from "react";
import elderlyService from "../../services/elderlyService";
import type { ElderlyProfileDto } from "../../types/elderly";
import attendanceService from "../../services/attendanceService";
import { DROPOFF_STATUS } from "../../services/attendanceService";
import type { AttendanceItem } from "../../services/attendanceService";
import PickupAbsencePanel from "./PickupAbsencePanel";
import FamilyShuttlePanel from "./FamilyShuttlePanel";

const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const formatTime = (value?: string | null) =>
  value ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "—";

const DropoffConfirmCard: React.FC<{
  record: AttendanceItem;
  onConfirmed: () => void;
  onError: (message: string) => void;
}> = ({ record, onConfirmed, onError }) => {
  const [busy, setBusy] = useState(false);
  const status = record.dropoffConfirmStatus;
  const meta = status ? DROPOFF_STATUS[status] : null;
  const canConfirm = status === "Pending" && record.isCheckOutConfirmed;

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
        <p className="text-sm font-semibold text-slate-900">🏠 Về nhà (xe đưa đón)</p>
        {meta && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.className}`}>{meta.label}</span>}
      </div>

      {status === "Pending" && (
        <p className="mt-1 text-xs text-amber-800">
          Vui lòng xác nhận trước {formatTime(record.dropoffConfirmDeadline)}. Sau 21:00 hệ thống tự xác nhận.
        </p>
      )}
      {status === "Confirmed" && (
        <p className="mt-1 text-xs text-teal-800">Gia đình đã xác nhận lúc {formatTime(record.dropoffConfirmedAt)}.</p>
      )}
      {status === "AutoConfirmed" && (
        <p className="mt-1 text-xs text-slate-700">Hệ thống tự xác nhận do quá hạn.</p>
      )}

      {canConfirm && (
        <div className="mt-2">
          <button
            disabled={busy}
            onClick={() => void send()}
            className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            Gia đình đã xác nhận
          </button>
        </div>
      )}
    </div>
  );
};

const FamilyAttendanceView: React.FC = () => {
  const [profiles, setProfiles] = useState<ElderlyProfileDto[]>([]);
  const [records, setRecords] = useState<AttendanceItem[]>([]);
  const [loading, setLoading] = useState(true);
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
          <p className="mt-1 text-sm text-slate-500">Theo dõi thời gian đến / rời trung tâm. Xe đưa đón: xác nhận đã về nhà tại đây.</p>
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
          <p className="mt-1 text-xs text-slate-500">Trạng thái cập nhật sau khi nhân viên xác nhận điểm danh / checkout.</p>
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
                    ? record.isDropoffConfirmationRequired
                      ? {
                          text:
                            record.dropoffConfirmStatus === "Pending"
                              ? "Chờ xác nhận về nhà"
                              : record.dropoffConfirmStatus === "Confirmed"
                                ? "Gia đình đã xác nhận"
                                : "Tự xác nhận (quá hạn)",
                          className: "bg-blue-50 text-blue-700",
                        }
                      : { text: "Đã check-out", className: "bg-blue-50 text-blue-700" }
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

                  {record?.isDropoffConfirmationRequired && record.isCheckOutConfirmed && record.checkOutAt && (
                    <DropoffConfirmCard
                      record={record}
                      onConfirmed={() => {
                        setNotice("Gia đình đã xác nhận.");
                        void reload(true);
                      }}
                      onError={(message) => {
                        setNotice("");
                        setError(message);
                      }}
                    />
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {!loading && (
        <FamilyShuttlePanel
          elderly={profiles.map((p) => ({ elderlyId: p.elderlyId, fullName: p.fullName, address: p.address }))}
        />
      )}
      {!loading && <PickupAbsencePanel elderly={profiles.map((p) => ({ elderlyId: p.elderlyId, fullName: p.fullName }))} />}
    </div>
  );
};

export default FamilyAttendanceView;
