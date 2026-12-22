import { useLiveRefresh } from "../../services/useLiveRefresh";
import React, { useEffect, useMemo, useState, useRef } from "react";
import elderlyService from "../../services/elderlyService";
import familyCareLogService from "../../services/familyCareLogService";
import type { CareLogDay } from "../../services/careLogService";
import type { FamilyIncident, HealthHistory } from "../../services/familyCareLogService";
import type { ElderlyProfileDto } from "../../types/elderly";
import scheduleService from "../../services/scheduleService";
import { useLanguage } from "../../i18n/LanguageContext";
import { careLabels } from "../../i18n/careLabels";
import type { ScheduleDay } from "../../services/scheduleService";
import FamilyIncidentDetailModal from "./FamilyIncidentDetailModal";
import {
  DoseCard,
  EmptyMessage,
  IncidentCard,
  LoadingMessage,
  SectionButton,
  SectionHeader,
  TimelineEntry,
  scheduleStatusClass,
} from "./FamilyHealthTrackingView";

/**
 * Lịch sử theo dõi sức khỏe theo từng ngày (gia đình).
 * Không thêm bảng, không thêm API: dùng lại timeline, health, incidents và schedule của /api/family/care-logs.
 */

type DaySection = "activities" | "timeline" | "health" | "incidents";

interface DayRow {
  date: string;
  log: CareLogDay | null;
  vitalCount: number;
  doseCount: number;
  incidentCount: number;
}

/** Ngày theo giờ máy (yyyy-MM-dd) — dùng để gom liều thuốc / sự cố vào đúng ngày. */
const localDateKey = (value: string) => new Date(value).toLocaleDateString("en-CA");

const formatLongDate = (value: string, locale: string) => new Date(`${value}T00:00:00`).toLocaleDateString(locale, {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const formatShortDate = (value: string, locale: string) => new Date(`${value}T00:00:00`).toLocaleDateString(locale, {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
});

const FamilyHealthHistoryView: React.FC = () => {
  const { tr, lang, locale } = useLanguage();
  const L = careLabels(lang);
  const [profiles, setProfiles] = useState<ElderlyProfileDto[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [days, setDays] = useState(30);
  const [refreshTick, setRefreshTick] = useState(0);
  const loadedKey = useRef("");
  const [timeline, setTimeline] = useState<CareLogDay[]>([]);
  const [health, setHealth] = useState<HealthHistory | null>(null);
  const [incidents, setIncidents] = useState<FamilyIncident[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<ScheduleDay | null>(null);
  const [section, setSection] = useState<DaySection>("timeline");
  const [selectedIncident, setSelectedIncident] = useState<FamilyIncident | null>(null);
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    elderlyService.getMyElderlyProfiles()
      .then((response) => {
        if (cancelled) return;
        const people = response.data ?? [];
        setProfiles(people);
        setSelectedId(people[0]?.elderlyId ?? null);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.response?.data?.message || tr("Không tải được hồ sơ người thân.", "Could not load relative profiles."));
      })
      .finally(() => { if (!cancelled) setLoadingProfiles(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (selectedId === null) return;
    let cancelled = false;
    // Tải lại do có dữ liệu mới thì giữ nội dung đang xem, không hiện "đang tải"
    const key = `${selectedId}-${days}`;
    if (loadedKey.current !== key) setLoading(true);
    loadedKey.current = key;
    setError("");
    Promise.all([
      familyCareLogService.getTimeline(selectedId, days),
      familyCareLogService.getHealth(selectedId, days),
      familyCareLogService.getIncidents(days),
    ])
      .then(([timelineResult, healthResult, incidentResult]) => {
        if (cancelled) return;
        setTimeline(timelineResult);
        setHealth(healthResult);
        setIncidents(incidentResult.filter((incident) => incident.elderlyId === selectedId));
      })
      .catch((err: any) => {
        if (cancelled) return;
        setTimeline([]);
        setHealth(null);
        setIncidents([]);
        setError(err?.response?.data?.message || tr("Không tải được lịch sử chăm sóc.", "Could not load care history."));
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [selectedId, days, refreshTick]);
  useLiveRefresh(["health", "incidents"], () => setRefreshTick((value) => value + 1));

  // Gom mọi nguồn theo ngày: ngày có nhật ký, có liều thuốc hoặc có sự cố đều hiện trong danh sách.
  const dayRows = useMemo<DayRow[]>(() => {
    const rows = new Map<string, DayRow>();
    const rowOf = (date: string) => {
      let row = rows.get(date);
      if (!row) {
        row = { date, log: null, vitalCount: 0, doseCount: 0, incidentCount: 0 };
        rows.set(date, row);
      }
      return row;
    };
    timeline.forEach((day) => { rowOf(day.date).log = day; });
    health?.vitals.forEach((entry) => { rowOf(localDateKey(entry.recordedAt)).vitalCount += 1; });
    health?.doses.forEach((dose) => { rowOf(localDateKey(dose.scheduledAt)).doseCount += 1; });
    incidents.forEach((incident) => { rowOf(localDateKey(incident.occurredAt)).incidentCount += 1; });
    return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [timeline, health, incidents]);

  // Giữ ngày đang chọn nếu còn trong danh sách, không thì chọn ngày gần nhất.
  useEffect(() => {
    setSelectedDate((current) => current && dayRows.some((row) => row.date === current) ? current : dayRows[0]?.date ?? null);
  }, [dayRows]);

  useEffect(() => {
    if (selectedId === null || !selectedDate) {
      setSchedule(null);
      return;
    }
    let cancelled = false;
    setLoadingSchedule(true);
    scheduleService.getFamilyDay(selectedId, selectedDate)
      .then((result) => { if (!cancelled) setSchedule(result); })
      .catch(() => { if (!cancelled) setSchedule(null); })
      .finally(() => { if (!cancelled) setLoadingSchedule(false); });
    return () => { cancelled = true; };
  }, [selectedId, selectedDate]);

  const selectedRow = dayRows.find((row) => row.date === selectedDate) ?? null;
  const dayEntries = useMemo(
    () => [...(selectedRow?.log?.entries ?? [])].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)),
    [selectedRow],
  );
  const dayVitals = (health?.vitals ?? []).filter((entry) => localDateKey(entry.recordedAt) === selectedDate);
  const dayDoses = (health?.doses ?? [])
    .filter((dose) => localDateKey(dose.scheduledAt) === selectedDate)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const dayIncidents = incidents.filter((incident) => localDateKey(incident.occurredAt) === selectedDate);
  const givenDoses = dayDoses.filter((dose) => dose.status === "Given").length;
  const selected = profiles.find((person) => person.elderlyId === selectedId) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{tr("Lịch sử theo dõi sức khỏe", "Health history")}</h2>
          <p className="mt-1 text-sm text-slate-500">{tr("Chọn một ngày để xem lại toàn bộ nhật ký chăm sóc, chỉ số, thuốc và sự cố của ngày đó.", "Pick a day to review its full care log, vital signs, medication and incidents.")}</p>
        </div>
        <label className="text-sm font-medium text-slate-600">
          {tr("Khoảng thời gian", "Time range")}
          <select value={days} onChange={(event) => setDays(Number(event.target.value))} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2">
            <option value={7}>{tr("7 ngày gần nhất", "Last 7 days")}</option>
            <option value={30}>{tr("30 ngày gần nhất", "Last 30 days")}</option>
            <option value={90}>{tr("90 ngày gần nhất", "Last 90 days")}</option>
          </select>
        </label>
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
              {selected && <p className="mt-3 text-xs text-slate-500">{tr(`${dayRows.length} ngày có dữ liệu trong ${days} ngày gần nhất. Ghi chú nội bộ của nhân viên được ẩn.`, `${dayRows.length} day(s) with data in the last ${days} days. Staff internal notes are hidden.`)}</p>}
            </section>

            <div className="grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
              <aside className="rounded-xl border border-slate-200 bg-white p-2 max-h-72 overflow-y-auto lg:max-h-[70vh]" aria-label={tr("Danh sách ngày", "Day list")}>
                {loading ? <LoadingMessage />
                  : dayRows.length === 0 ? <EmptyMessage text={tr("Chưa có dữ liệu chăm sóc trong khoảng thời gian này.", "No care data in this period.")} />
                    : <ul className="space-y-1">{dayRows.map((row) => {
                      const active = row.date === selectedDate;
                      return (
                        <li key={row.date}>
                          <button
                            type="button"
                            onClick={() => setSelectedDate(row.date)}
                            aria-current={active ? "date" : undefined}
                            className={`w-full rounded-lg px-3 py-2.5 text-left transition ${active ? "bg-teal-600 text-white" : "hover:bg-slate-50"}`}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold capitalize">{formatShortDate(row.date, locale)}</span>
                              <span className={`text-xs ${active ? "text-teal-50" : "text-slate-500"}`}>{row.log?.entries.length ?? 0} {tr("ghi nhận", "entries")}</span>
                            </span>
                            <span className={`mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] ${active ? "text-teal-50" : "text-slate-500"}`}>
                              {row.log?.isClosed && <span>✔ {tr("Đã chốt ngày", "Day closed")}</span>}
                              {row.log?.isMedicalDone && <span>✔ {tr("Hoàn tất y tế", "Medical check completed")}</span>}
                              {row.doseCount > 0 && <span>{tr("Thuốc", "Meds")} {row.doseCount}</span>}
                              {row.incidentCount > 0 && <span className={active ? "" : "font-semibold text-rose-600"}>⚠ {row.incidentCount} {tr("sự cố", "incident(s)")}</span>}
                            </span>
                          </button>
                        </li>
                      );
                    })}</ul>}
              </aside>

              <section className="min-w-0 space-y-4">
                {!selectedRow ? <div className="rounded-xl border border-slate-200 bg-white p-6"><EmptyMessage text={tr("Chọn một ngày ở danh sách bên trái.", "Select a day from the list on the left.")} /></div>
                  : <>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-bold capitalize text-slate-900">{formatLongDate(selectedRow.date, locale)}</h3>
                        <div className="flex flex-wrap gap-2 text-xs font-semibold">
                          {selectedRow.log?.isMedicalDone && <span className="rounded-full bg-teal-50 px-2.5 py-1 text-teal-700">{tr("Hoàn tất y tế", "Medical check completed")}</span>}
                          <span className={`rounded-full px-2.5 py-1 ${selectedRow.log?.isClosed ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-600"}`}>{selectedRow.log?.isClosed ? tr("Đã chốt ngày", "Day closed") : tr("Chưa chốt ngày", "Day not closed")}</span>
                        </div>
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                        <DayStat label={tr("Hoạt động", "Activities")} value={schedule?.packageId ? `${schedule.doneCount}/${schedule.requiredCount}` : "—"} />
                        <DayStat label={tr("Ghi nhận", "Entries")} value={String(dayEntries.length)} />
                        <DayStat label={tr("Thuốc đã uống", "Meds taken")} value={dayDoses.length ? `${givenDoses}/${dayDoses.length}` : "—"} />
                        <DayStat label={tr("Sự cố", "Incidents")} value={String(dayIncidents.length)} />
                      </dl>
                    </div>

                    <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2">
                      <SectionButton active={section === "timeline"} onClick={() => setSection("timeline")}>{tr("Nhật ký", "Care log")} ({dayEntries.length})</SectionButton>
                      <SectionButton active={section === "activities"} onClick={() => setSection("activities")}>{tr("Hoạt động", "Activities")} ({schedule?.doneCount ?? 0}/{schedule?.requiredCount ?? 0})</SectionButton>
                      <SectionButton active={section === "health"} onClick={() => setSection("health")}>{tr("Chỉ số & thuốc", "Vitals & medication")} ({dayVitals.length + dayDoses.length})</SectionButton>
                      <SectionButton active={section === "incidents"} onClick={() => setSection("incidents")}>{tr("Sự cố", "Incidents")} ({dayIncidents.length})</SectionButton>
                    </div>

                    {section === "timeline" && <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                      <SectionHeader title={tr("Nhật ký chăm sóc trong ngày", "Care log of the day")} subtitle={selected?.fullName} />
                      {dayEntries.length === 0 ? <EmptyMessage text={tr("Ngày này không có ghi nhận chăm sóc.", "No care entries on this day.")} />
                        : <ol className="ml-1.5 space-y-4 border-l-2 border-teal-100 pl-5 sm:pl-7">{dayEntries.map((entry) => <TimelineEntry key={entry.careLogId} entry={entry} />)}</ol>}
                    </div>}

                    {section === "activities" && <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                      <SectionHeader title={tr("Hoạt động theo lịch của gói", "Package scheduled activities")} subtitle={schedule?.packageName ? `${tr("Gói", "Package")} ${schedule.packageName}` : undefined} />
                      {loadingSchedule ? <LoadingMessage />
                        : !schedule?.packageId ? <EmptyMessage text={tr("Ngày này cụ không có gói dịch vụ còn hiệu lực nên không có lịch hoạt động.", "No active service package on this day, so there is no activity schedule.")} />
                          : schedule.items.length === 0 ? <EmptyMessage text={tr("Ngày này không có hoạt động theo lịch.", "No scheduled activities on this day.")} />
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
                    </div>}

                    {section === "health" && <div className="grid gap-5 xl:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                        <SectionHeader title={tr("Các lần đo chỉ số", "Vital sign readings")} />
                        {dayVitals.length === 0 ? <EmptyMessage text={tr("Ngày này không có lần đo chỉ số.", "No vital sign readings on this day.")} />
                          : <ol className="ml-1.5 space-y-4 border-l-2 border-teal-100 pl-5 sm:pl-7">{dayVitals.map((entry) => <TimelineEntry key={entry.careLogId} entry={entry} />)}</ol>}
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                        <SectionHeader title={tr("Thuốc trong ngày", "Medication of the day")} />
                        {dayDoses.length === 0 ? <EmptyMessage text={tr("Ngày này không có liều thuốc.", "No medication doses on this day.")} />
                          : <div className="space-y-3">{dayDoses.map((dose) => <DoseCard key={dose.medicationRecordId} dose={dose} />)}</div>}
                      </div>
                    </div>}

                    {section === "incidents" && <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                      <SectionHeader title={tr("Sự cố trong ngày", "Incidents of the day")} />
                      {dayIncidents.length === 0 ? <EmptyMessage text={tr("Ngày này không có sự cố.", "No incidents on this day.")} />
                        : <div className="space-y-3">{dayIncidents.map((incident) => <IncidentCard key={incident.incidentId} incident={incident} onViewDetail={setSelectedIncident} />)}</div>}
                    </div>}
                  </>}
              </section>
            </div>
          </>}

      <FamilyIncidentDetailModal incident={selectedIncident} open={!!selectedIncident} onClose={() => setSelectedIncident(null)} />
    </div>
  );
};

const DayStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-lg bg-slate-50 px-3 py-2">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="mt-0.5 font-bold text-slate-900">{value}</dd>
  </div>
);

export default FamilyHealthHistoryView;
