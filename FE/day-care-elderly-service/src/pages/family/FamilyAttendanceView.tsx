import { useLiveRefresh } from "../../services/useLiveRefresh";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import elderlyService from "../../services/elderlyService";
import type { ElderlyProfileDto } from "../../types/elderly";
import attendanceService from "../../services/attendanceService";
import { DROPOFF_STATUS } from "../../services/attendanceService";
import type { AttendanceItem } from "../../services/attendanceService";
import PickupAbsencePanel from "./PickupAbsencePanel";
import { contentEn } from "../../i18n/contentEn";
import { useLanguage } from "../../i18n/LanguageContext";
import { careLabels } from "../../i18n/careLabels";

const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const FamilyAttendanceView: React.FC = () => {
  const { tr, locale, lang } = useLanguage();
  const L = careLabels(lang);
  const formatTime = (value?: string | null) =>
    value ? new Date(value).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "—";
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
      setError(err?.response?.data?.message || tr("Không tải được thông tin điểm danh.", "Could not load attendance information."));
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
          (r.isDropoffConfirmationRequired || (!r.checkOutAt && r.status === "Present")),
      ),
    [records],
  );

  const confirmHome = async (record: AttendanceItem) => {
    if (!window.confirm(tr(`Xác nhận ${record.elderlyName} đã về nhà?`, `Confirm that ${record.elderlyName} is home?`))) return;
    setBusyId(record.attendanceId);
    setError("");
    try {
      if (record.checkOutAt && record.isDropoffConfirmationRequired) {
        await attendanceService.confirmDropoff(record.attendanceId, true);
      } else {
        await attendanceService.familyShuttleCheckOut(record.elderlyId);
      }
      setNotice(tr(`Đã xác nhận ${record.elderlyName} về nhà.`, `Confirmed that ${record.elderlyName} is home.`));
      await reload(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || tr("Không xác nhận được.", "Could not confirm."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{tr("Điểm danh người thân", "Relative attendance")}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {tr("Theo dõi giờ đến / rời trung tâm. Người đi xe đưa đón: gia đình tự checkout khi cụ về nhà.", "Track arrival and departure times. For shuttle users, the family checks out when the relative gets home.")}
          </p>
        </div>
        <span className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">
          {tr("Hôm nay", "Today")} · {new Date().toLocaleDateString(locale)}
        </span>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="font-semibold text-slate-800">{tr("Danh sách điểm danh", "Attendance list")}</h3>
          <p className="mt-1 text-xs text-slate-500">{tr("Cập nhật sau khi nhân viên chốt sổ điểm danh / checkout.", "Updated after staff finalize attendance / check-out.")}</p>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-slate-500">{tr("Đang tải dữ liệu…", "Loading data…")}</p>
        ) : profiles.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{tr("Bạn chưa có hồ sơ người thân liên kết.", "You have no linked relative profiles.")}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {profiles.map((elderly) => {
              const record = recordByElderly.get(elderly.elderlyId);
              const checkedOut = Boolean(record?.checkOutAt && record.isCheckOutConfirmed);
              const badge = !record
                ? { text: tr("Chưa điểm danh", "Not checked in"), className: "bg-slate-100 text-slate-600" }
                : record.status === "Absent"
                  ? { text: tr("Vắng mặt", "Absent"), className: "bg-rose-50 text-rose-700" }
                  : checkedOut
                    ? { text: tr("Đã check-out", "Checked out"), className: "bg-blue-50 text-blue-700" }
                    : { text: tr("Đang ở trung tâm", "At the center"), className: "bg-teal-50 text-teal-700" };

              return (
                <article key={elderly.elderlyId} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-semibold text-slate-900">{elderly.fullName}</h4>
                      <p className="mt-1 text-sm text-slate-500">
                        {elderly.centerName || tr("Trung tâm chăm sóc", "Care center")}
                        {elderly.relationship ? ` · ${contentEn(lang, elderly.relationship)}` : ""}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>{badge.text}</span>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">{tr("Giờ đến", "Arrival time")}</p>
                      <p className="mt-1 text-sm font-semibold">
                        {record?.status === "Absent" ? tr("Vắng", "Absent") : formatTime(record?.checkInAt)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">{tr("Giờ rời trung tâm", "Departure time")}</p>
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
            <h3 className="font-semibold text-slate-900">{tr("Xe đưa đón — xác nhận về nhà", "Shuttle — confirm arrival home")}</h3>
            <p className="mt-1 text-xs text-slate-600">
              {tr("Khi staff ghi nhận cụ đã lên xe và chốt sổ, bạn nhận thông báo. Bấm xác nhận khi cụ về đến nhà (tự xác nhận sau 21:00 nếu quên).", "When staff record that your relative boarded the shuttle and finalize, you get a notification. Tap confirm once they arrive home (auto-confirmed after 9 PM if you forget).")}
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
                  ? { label: tr("Đang ở trung tâm", "At the center"), className: "bg-slate-100 text-slate-600" }
                  : null;

              return (
                <article key={record.attendanceId} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-semibold text-slate-900">{record.elderlyName}</h4>
                      <p className="mt-1 text-sm text-slate-500">
                        {stillAtCenter
                          ? tr(`Đang ở trung tâm · check-in ${formatTime(record.checkInAt)}`, `At the center · checked in ${formatTime(record.checkInAt)}`)
                          : tr(`Đã lên xe lúc ${formatTime(record.checkOutAt)}`, `Boarded the shuttle at ${formatTime(record.checkOutAt)}`)}
                      </p>
                    </div>
                    {meta && (
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${meta.className}`}>{status ? L.dropoff(status, meta.label) : meta.label}</span>
                    )}
                  </div>

                  {(needHomeConfirm || stillAtCenter) && (
                    <button
                      disabled={busyId === record.attendanceId}
                      onClick={() => void confirmHome(record)}
                      className="mt-3 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {tr("Đã về nhà", "Arrived home")}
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
