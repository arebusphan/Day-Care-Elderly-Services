import { useLiveRefresh } from "../../services/useLiveRefresh";
import React, { useEffect, useMemo, useState } from "react";
import elderlyService from "../../services/elderlyService";
import familyCareLogService from "../../services/familyCareLogService";
import type { CareLogDay, CareLogEntry } from "../../services/careLogService";
import type { DoseRecord, FamilyIncident, HealthHistory } from "../../services/familyCareLogService";
import type { ElderlyProfileDto } from "../../types/elderly";
import CareLogDataDetails from "../../components/CareLogDataDetails";
import CareLogMedia from "../../components/CareLogMedia";
import { useLanguage } from "../../i18n/LanguageContext";
import { careLabels } from "../../i18n/careLabels";
import scheduleService from "../../services/scheduleService";
import type { ScheduleDay, ScheduleStatus } from "../../services/scheduleService";
import FamilyIncidentDetailModal from "./FamilyIncidentDetailModal";

const scheduleStatusClass: Record<ScheduleStatus, string> = {
  Done: "bg-teal-50 text-teal-700",
  Skipped: "bg-slate-100 text-slate-600",
  Overdue: "bg-amber-50 text-amber-800",
  Pending: "bg-slate-50 text-slate-500",
};

const formatDate = (value: string, locale: string) => new Date(`${value}T00:00:00`).toLocaleDateString(locale, {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const formatTime = (value: string, locale: string) => new Date(value).toLocaleTimeString(locale, {
  hour: "2-digit",
  minute: "2-digit",
});

type TrackingSection = "activities" | "timeline" | "health" | "incidents";

const FamilyHealthTrackingView: React.FC = () => {
  const { tr, lang } = useLanguage();
  const L = careLabels(lang);
  const [profiles, setProfiles] = useState<ElderlyProfileDto[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [days, setDays] = useState(30);
  const [refreshTick, setRefreshTick] = useState(0);
  const [today, setToday] = useState<CareLogDay | null>(null);
  const [timeline, setTimeline] = useState<CareLogDay[]>([]);
  const [health, setHealth] = useState<HealthHistory | null>(null);
  const [incidents, setIncidents] = useState<FamilyIncident[]>([]);
  const [schedule, setSchedule] = useState<ScheduleDay | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<FamilyIncident | null>(null);
  const [activeSection, setActiveSection] = useState<TrackingSection>("activities");
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    elderlyService.getMyElderlyProfiles()
      .then((response) => {
        if (cancelled) return;
        const people = response.data ?? [];
        setProfiles(people);
        setSelectedId((current) => current && people.some((person) => person.elderlyId === current)
          ? current
          : people[0]?.elderlyId ?? null);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.response?.data?.message || tr("Không tải được hồ sơ người thân.", "Could not load relative profiles."));
      })
      .finally(() => { if (!cancelled) setLoadingProfiles(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (selectedId === null) {
      setTimeline([]);
      return;
    }

    let cancelled = false;
    setLoadingTimeline(true);
    setError("");
    // Số đếm lấy từ chính các mục đang hiển thị (timeline), không dùng /history vì API đó đếm khác.
    Promise.all([
      familyCareLogService.getTimeline(selectedId, days),
      familyCareLogService.getDay(selectedId),
      familyCareLogService.getHealth(selectedId, days),
      familyCareLogService.getIncidents(days),
      // Lịch hoạt động lỗi thì vẫn hiện các phần còn lại
      scheduleService.getFamilyDay(selectedId).catch(() => null),
    ])
      .then(([timelineResult, todayResult, healthResult, incidentResult, scheduleResult]) => {
        if (cancelled) return;
        setSchedule(scheduleResult);
        setTimeline(timelineResult);
        setToday(todayResult);
        setHealth(healthResult);
        setIncidents(incidentResult.filter((incident) => incident.elderlyId === selectedId));
      })
      .catch((err: any) => {
        if (!cancelled) {
          setTimeline([]);
          setToday(null);
          setSchedule(null);
          setHealth(null);
          setIncidents([]);
          setError(err?.response?.data?.message || tr("Không tải được dòng thời gian chăm sóc.", "Could not load the care timeline."));
        }
      })
      .finally(() => { if (!cancelled) setLoadingTimeline(false); });
    return () => { cancelled = true; };
  }, [selectedId, days, refreshTick]);

  useEffect(() => {
    if (selectedId === null) return;
    const timer = window.setInterval(() => setRefreshTick((value) => value + 1), 15000);
    return () => window.clearInterval(timer);
  }, [selectedId]);

  useLiveRefresh(["health", "incidents"], () => setRefreshTick((value) => value + 1));

  const selected = useMemo(
    () => profiles.find((person) => person.elderlyId === selectedId) ?? null,
    [profiles, selectedId],
  );
  const entryCount = timeline.reduce((count, day) => count + day.entries.length, 0);
  const selectedIncidents = incidents.filter((incident) => incident.elderlyId === selectedId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{tr("Theo dõi sức khỏe", "Health tracking")}</h2>
          <p className="mt-1 text-sm text-slate-500">{tr("Nhật ký chăm sóc do nhân viên ghi nhận; dữ liệu tự cập nhật sau mỗi 15 giây.", "Care logs recorded by staff; data refreshes automatically every 15 seconds.")}</p>
        </div>
        <label className="text-sm font-medium text-slate-600">
          {tr("Khoảng thời gian", "Time range")}
          <select value={days} onChange={(event) => setDays(Number(event.target.value))} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2">
            <option value={7}>{tr("7 ngày gần nhất", "Last 7 days")}</option>
            <option value={30}>{tr("30 ngày gần nhất", "Last 30 days")}</option>
            <option value={90}>{tr("90 ngày gần nhất", "Last 90 days")}</option>
          </select>
        </label>
        <button type="button" onClick={() => setRefreshTick((value) => value + 1)} disabled={loadingTimeline} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{loadingTimeline ? tr("Đang cập nhật…", "Updating…") : tr("Làm mới", "Refresh")}</button>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      {loadingProfiles ? <div className="rounded-xl border bg-white p-6 text-sm text-slate-500">{tr("Đang tải hồ sơ…", "Loading profiles…")}</div>
        : profiles.length === 0 ? <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">{tr("Bạn chưa có hồ sơ người thân liên kết.", "You have no linked relative profiles.")}</div>
          : <>
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <label className="block max-w-md text-sm font-medium text-slate-700">
                {tr("Người thân", "Relative")}
                <select value={selectedId ?? ""} onChange={(event) => setSelectedId(Number(event.target.value))} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                  {profiles.map((person) => <option key={person.elderlyId} value={person.elderlyId}>{person.fullName}</option>)}
                </select>
              </label>
              {selected && <p className="mt-3 text-xs text-slate-500">{tr(`Hiển thị dữ liệu ${days} ngày gần nhất. Ghi chú nội bộ của nhân viên được ẩn.`, `Showing data for the last ${days} days. Staff internal notes are hidden.`)}</p>}
            </section>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
              <SummaryCard label={tr("Hoạt động hôm nay", "Today's activities")} value={schedule?.doneCount ?? 0} detail={schedule?.packageId ? tr(`/ ${schedule.requiredCount} việc đã làm`, `/ ${schedule.requiredCount} tasks done`) : tr("chưa có lịch", "no schedule")} />
              <SummaryCard label={tr("Ghi nhận hôm nay", "Entries today")} value={today?.entries.length ?? 0} detail={tr("trong ngày", "today")} />
              <SummaryCard label={tr("Ngày có ghi nhận", "Days with entries")} value={timeline.length} detail={tr(`${entryCount} ghi nhận`, `${entryCount} entries`)} />
              <SummaryCard label={tr("Chỉ số sức khỏe", "Vital signs")} value={health?.vitals.length ?? 0} detail={tr("lần đo", "readings")} />
              <SummaryCard label={tr("Lịch sử thuốc", "Medication history")} value={health?.doses.length ?? 0} detail={tr("liều trong kỳ", "doses in period")} />
              <SummaryCard label={tr("Sự cố / cảnh báo", "Incidents / alerts")} value={selectedIncidents.length} detail={tr("ghi nhận", "recorded")} />
            </div>

            <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2">
              <SectionButton active={activeSection === "activities"} onClick={() => setActiveSection("activities")}>{tr("Hoạt động hôm nay", "Today's activities")} ({schedule?.doneCount ?? 0}/{schedule?.requiredCount ?? 0})</SectionButton>
              <SectionButton active={activeSection === "timeline"} onClick={() => setActiveSection("timeline")}>{tr("Nhật ký", "Care log")} ({entryCount})</SectionButton>
              <SectionButton active={activeSection === "health"} onClick={() => setActiveSection("health")}>{tr("Chỉ số & thuốc", "Vitals & medication")} ({(health?.vitals.length ?? 0) + (health?.doses.length ?? 0)})</SectionButton>
              <SectionButton active={activeSection === "incidents"} onClick={() => setActiveSection("incidents")}>{tr("Sự cố", "Incidents")} ({selectedIncidents.length})</SectionButton>
            </div>

            {activeSection === "activities" && <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
              <SectionHeader title={tr("Hoạt động hôm nay theo lịch", "Today's scheduled activities")} subtitle={schedule?.packageName ? `${selected?.fullName} · ${tr("gói", "package")} ${schedule.packageName}` : selected?.fullName} />
              {loadingTimeline && !schedule ? <LoadingMessage />
                : !schedule?.packageId ? <EmptyMessage text={tr("Cụ chưa có gói dịch vụ còn hiệu lực hôm nay nên chưa có lịch hoạt động.", "Your relative has no active service package today, so there is no activity schedule.")} />
                  : schedule.items.length === 0 ? <EmptyMessage text={tr("Hôm nay không có hoạt động theo lịch.", "No scheduled activities today.")} />
                    : <ol className="space-y-2">{schedule.items.map((item) => (
                      <li key={item.packageActivityId} className="flex flex-wrap items-start gap-3 rounded-lg border border-slate-100 p-3">
                        <span className="w-24 shrink-0 text-xs font-semibold text-slate-600">{item.startTime}–{item.endTime}</span>
                        <div className="min-w-[12rem] flex-1">
                          <p className="text-sm font-medium text-slate-800">{item.activityName}</p>
                          {item.purpose && <p className="mt-0.5 text-xs text-slate-500">{tr("Để", "For")}: {item.purpose}</p>}
                          {item.note && item.status !== "Pending" && <p className="mt-1 text-xs text-slate-600">{item.status === "Skipped" ? tr("Lý do bỏ qua: ", "Reason skipped: ") : ""}{item.note}</p>}
                        </div>
                        <span className={`ml-auto shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${scheduleStatusClass[item.status]}`}>{item.status === "Overdue" ? tr("Chưa ghi nhận", "Not recorded") : L.schedule(item.status)}</span>
                      </li>
                    ))}</ol>}
            </section>}

            {activeSection === "timeline" && <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
              <SectionHeader title={tr("Dòng thời gian chăm sóc", "Care timeline")} subtitle={selected?.fullName} />
              {loadingTimeline ? <LoadingMessage />
                : timeline.length === 0 ? <EmptyMessage text={tr("Chưa có ghi nhận chăm sóc trong khoảng thời gian này.", "No care entries in this period.")} />
                  : <div className="space-y-8">{timeline.map((day) => <TimelineDay key={day.date} day={day} />)}</div>}
            </section>}

            {activeSection === "health" && <div className="grid gap-5 xl:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                <SectionHeader title={tr("Các lần đo chỉ số", "Vital sign readings")} subtitle={tr("Thông tin sức khỏe do nhân viên ghi nhận", "Health information recorded by staff")} />
                {loadingTimeline ? <LoadingMessage /> : !health?.vitals.length ? <EmptyMessage text={tr("Chưa có lần đo chỉ số trong khoảng thời gian này.", "No vital sign readings in this period.")} />
                  : <div className="space-y-4">{health.vitals.map((entry) => <TimelineEntry key={entry.careLogId} entry={entry} />)}</div>}
              </section>
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                <SectionHeader title={tr("Lịch sử thuốc", "Medication history")} subtitle={tr("Liều đã đến hạn hoặc đã được ghi nhận", "Doses that were due or recorded")} />
                {loadingTimeline ? <LoadingMessage /> : !health?.doses.length ? <EmptyMessage text={tr("Chưa có liều thuốc trong khoảng thời gian này.", "No medication doses in this period.")} />
                  : <div className="space-y-3">{health.doses.map((dose) => <DoseCard key={dose.medicationRecordId} dose={dose} />)}</div>}
              </section>
            </div>}

            {activeSection === "incidents" && <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
              <SectionHeader title={tr("Sự cố và cảnh báo", "Incidents and alerts")} subtitle={tr("Các sự cố được báo cho gia đình", "Incidents reported to the family")} />
              {loadingTimeline ? <LoadingMessage /> : !selectedIncidents.length ? <EmptyMessage text={tr("Không có sự cố hoặc cảnh báo trong khoảng thời gian này.", "No incidents or alerts in this period.")} />
                : <div className="space-y-3">{selectedIncidents.map((incident) => <IncidentCard key={incident.incidentId} incident={incident} onViewDetail={setSelectedIncident} />)}</div>}
            </section>}
          </>}

      {/* Modal Bảng kê phụ phí vật tư & Chi tiết can thiệp cho gia đình */}
      <FamilyIncidentDetailModal
        incident={selectedIncident}
        open={!!selectedIncident}
        onClose={() => setSelectedIncident(null)}
      />
    </div>
  );
};

const SummaryCard: React.FC<{ label: string; value: number; detail: string }> = ({ label, value, detail }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4">
    <p className="text-xs font-medium text-slate-500">{label}</p>
    <div className="mt-2 flex items-baseline gap-2"><span className="text-2xl font-bold text-slate-900">{value}</span><span className="text-xs text-slate-500">{detail}</span></div>
  </div>
);

const SectionButton: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
  <button type="button" onClick={onClick} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${active ? "bg-teal-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
    {children}
  </button>
);

const SectionHeader: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
  <div className="mb-4 border-b border-slate-100 pb-3">
    <h3 className="font-semibold text-slate-900">{title}</h3>
    {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
  </div>
);

const LoadingMessage: React.FC = () => {
  const { tr } = useLanguage();
  return <p className="py-8 text-center text-sm text-slate-500">{tr("Đang tải dữ liệu chăm sóc…", "Loading care data…")}</p>;
};

const EmptyMessage: React.FC<{ text: string }> = ({ text }) => <p className="py-8 text-center text-sm text-slate-500">{text}</p>;

const statusClass = (status: string) => {
  const normalized = status.toLowerCase();
  if (normalized.includes("resolved") || normalized.includes("đã xử lý") || normalized.includes("given") || normalized.includes("đã uống")) return "bg-teal-50 text-teal-700";
  if (normalized.includes("high") || normalized.includes("urgent") || normalized.includes("open") || normalized.includes("từ chối")) return "bg-rose-50 text-rose-700";
  return "bg-amber-50 text-amber-700";
};

const DoseCard: React.FC<{ dose: DoseRecord }> = ({ dose }) => {
  const { tr, lang, locale } = useLanguage();
  const L = careLabels(lang);
  const statusText = L.dose(dose.status, dose.statusLabel || dose.status);
  return (
  <article className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h4 className="font-semibold text-slate-800">{dose.medicationName}</h4><p className="mt-1 text-sm text-slate-600">{tr("Liều dùng", "Dosage")}: {dose.dosage}</p></div>
      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(dose.statusLabel || dose.status)}`}>{statusText}</span>
    </div>
    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
      <div><dt className="text-slate-500">{tr("Lịch uống", "Scheduled")}</dt><dd className="mt-0.5 font-medium text-slate-700">{new Date(dose.scheduledAt).toLocaleString(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</dd></div>
      {dose.recordedAt && <div><dt className="text-slate-500">{tr("Đã ghi nhận lúc", "Recorded at")}</dt><dd className="mt-0.5 font-medium text-slate-700">{formatTime(dose.recordedAt, locale)}</dd></div>}
    </dl>
    {dose.instructions && <p className="mt-3 text-sm text-slate-600">{tr("Hướng dẫn", "Instructions")}: {dose.instructions}</p>}
    {dose.notes && <p className="mt-2 text-sm text-slate-600">{tr("Ghi chú", "Notes")}: {dose.notes}</p>}
    {dose.staffName && <p className="mt-3 text-xs text-slate-400">{tr("Ghi nhận bởi", "Recorded by")} {dose.staffName}</p>}
  </article>
  );
};

const IncidentCard: React.FC<{ incident: FamilyIncident; onViewDetail: (i: FamilyIncident) => void }> = ({
  incident,
  onViewDetail,
}) => {
  const { tr, lang, locale } = useLanguage();
  const L = careLabels(lang);
  return (
  <article className="rounded-xl border border-rose-100 bg-rose-50/50 p-4 transition hover:shadow-xs">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h4 className="font-semibold text-slate-900">
          {L.incidentType(incident.incidentType)}
        </h4>
        <p className="mt-1 text-sm text-slate-700">{incident.description}</p>
      </div>
      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(incident.severity)}`}>
        {tr("Mức", "Level")}: {L.severity(incident.severity)}
      </span>
    </div>
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
      <span>{new Date(incident.occurredAt).toLocaleString(locale)}</span>
      <span>{tr("Báo lúc", "Reported at")}: {new Date(incident.reportedAt).toLocaleString(locale)}</span>
      <span>{tr("Trạng thái", "Status")}: {L.incidentStatus(incident.status)}</span>
      {incident.reportedByName && <span>{tr("Báo bởi", "Reported by")}: {incident.reportedByName}</span>}
    </div>
    {incident.resolutionNotes && (
      <p className="mt-3 rounded-lg bg-white p-3 text-sm text-slate-600">{tr("Xử lý", "Resolution")}: {incident.resolutionNotes}</p>
    )}
    {incident.handlingActions && (
      <p className="mt-2 text-sm text-slate-600">{tr("Đã xử lý", "Handled")}: {incident.handlingActions}</p>
    )}
    {incident.hospitalName && (
      <p className="mt-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
        {tr("Chuyển viện", "Hospital transfer")}: {incident.hospitalName}
        {incident.hospitalTransferAt ? ` ${tr("lúc", "at")} ${new Date(incident.hospitalTransferAt).toLocaleString(locale)}` : ""}
      </p>
    )}
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-rose-100/80 pt-3">
      {(incident.supplyChargeAmount ?? 0) > 0 ? (
        <span className="text-xs font-semibold text-emerald-800">
          {tr("Phí vật tư tính riêng", "Separate supply charge")}: {(incident.supplyChargeAmount ?? 0).toLocaleString(locale)} {tr("đ", "VND")}
        </span>
      ) : (
        <span className="text-xs text-slate-400">{tr("Không có phụ phí vật tư", "No supply surcharge")}</span>
      )}
      <button
        type="button"
        onClick={() => onViewDetail(incident)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 shadow-2xs transition"
      >
        <span>{tr("Xem chi tiết can thiệp & bảng kê vật tư", "View intervention details & supply statement")}</span>
      </button>
    </div>
    {incident.resolvedAt && (
      <p className="mt-2 text-xs text-slate-400">{tr("Đã giải quyết", "Resolved")} {new Date(incident.resolvedAt).toLocaleString(locale)}</p>
    )}
  </article>
  );
};

const TimelineDay: React.FC<{ day: CareLogDay }> = ({ day }) => {
  const { tr, locale } = useLanguage();
  return (
  <section>
    <div className="mb-4 flex items-center gap-3">
      <span className="h-3 w-3 rounded-full bg-teal-600 ring-4 ring-teal-50" />
      <h4 className="font-semibold capitalize text-slate-800">{formatDate(day.date, locale)}</h4>
      <span className="text-xs text-slate-400">{day.entries.length} {tr("ghi nhận", "entries")}</span>
    </div>
    <ol className="ml-1.5 space-y-4 border-l-2 border-teal-100 pl-5 sm:ml-1.5 sm:pl-7">
      {[...day.entries].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)).map((entry) => <TimelineEntry key={entry.careLogId} entry={entry} />)}
    </ol>
  </section>
  );
};

const TimelineEntry: React.FC<{ entry: CareLogEntry }> = ({ entry }) => {
  const { tr, lang, locale } = useLanguage();
  const L = careLabels(lang);
  return (
  <li className="relative">
    <span className="absolute -left-[27px] top-4 h-3 w-3 rounded-full border-2 border-white bg-blue-500 shadow ring-1 ring-blue-200 sm:-left-[35px]" />
    <article className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-teal-800 ring-1 ring-slate-200">{L.careType(entry.careType)}</span>
        <time className="text-xs font-medium text-slate-500">{formatTime(entry.recordedAt, locale)}</time>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm font-medium text-slate-800">{entry.description}</p>
      {entry.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{entry.notes}</p>}
      <CareLogDataDetails data={entry.data} />
      <CareLogMedia items={entry.photos} />
      {(entry.activityName || entry.jobTitle) && <p className="mt-3 text-xs text-slate-500">{entry.activityName && <>{tr("Hoạt động", "Activity")}: {entry.activityName}</>}{entry.activityName && entry.jobTitle && " · "}{entry.jobTitle}</p>}
      <p className="mt-1 text-xs text-slate-400">{tr("Nhân viên", "Staff")}: {entry.staffName || tr("Nhân viên chăm sóc", "Care staff")}</p>
    </article>
  </li>
  );
};

// Dùng lại ở trang "Lịch sử sức khỏe" (FamilyHealthHistoryView)
export { DoseCard, EmptyMessage, IncidentCard, LoadingMessage, SectionButton, SectionHeader, TimelineEntry, scheduleStatusClass };

export default FamilyHealthTrackingView;
