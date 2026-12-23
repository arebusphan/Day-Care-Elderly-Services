import { CONDITION_LABELS, ROLE_LABELS, STATUS_LABELS } from "../../../services/scheduleService";
import { typeLabels, timeLabel, statusClass } from "./shared";
import type { CareLogContext } from "./useCareLog";

export default function ScheduleTab({ c }: { c: CareLogContext }) {
  const { activeSection, selected, schedule, week, isToday, saving, startRecording, setResolveNote, setDialog } = c;
  return (
    <>
      <section className={`rounded-xl border border-t-4 border-slate-200 !border-t-teal-500 bg-white p-4 ${activeSection === "schedule" ? "" : "hidden"}`}>
      {!selected ? <p className="text-sm text-slate-500">Chọn người cao tuổi để xem lịch.</p>
      : !schedule ? <p className="text-sm text-slate-500">Đang tải lịch...</p>
      : !schedule.packageId ? <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Cụ chưa có gói dịch vụ còn hiệu lực trong ngày này nên chưa có lịch hoạt động.</p>
      : <>
      <div className="-mx-4 -mt-4 mb-1 rounded-t-lg bg-teal-50 px-4 py-3 flex flex-wrap items-start justify-between gap-3">
      <div>
      <h3 className="font-semibold text-teal-900">Lịch hoạt động · gói {schedule.packageName}</h3>
      <p className="mt-1 text-xs text-slate-500">Đã làm {schedule.doneCount}/{schedule.requiredCount} việc bắt buộc{schedule.skippedCount ? ` · bỏ qua ${schedule.skippedCount}` : ""}{schedule.chronicConditions.length ? ` · bệnh nền: ${schedule.chronicConditions.map((c) => CONDITION_LABELS[c] ?? c).join(", ")}` : ""}</p>
      </div>
      {week && week.activityMinutesPlanned > 0 && <p className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs text-teal-800">Tuần này: {week.activityMinutesDone}/{week.activityMinutesPlanned} phút hoạt động</p>}
      </div>
      {schedule.items.length === 0 ? <p className="py-5 text-center text-sm text-slate-500">Không có hoạt động trong ngày này (Chủ nhật hoặc lịch gói trống).</p> :
      <ol className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-100">{schedule.items.map((item) => (
      <li key={item.packageActivityId} className={`flex flex-wrap items-start gap-3 border-l-4 px-3 py-3 ${item.status === "Done" ? "!border-l-emerald-500 bg-emerald-50/40" : item.status === "Skipped" ? "!border-l-slate-400 bg-slate-50" : item.status === "Overdue" ? "!border-l-rose-500 bg-rose-50/40" : "!border-l-amber-400"}`}>
      <span className="w-24 shrink-0 text-xs font-semibold text-slate-600">{item.startTime}–{item.endTime}</span>
      <div className="min-w-[12rem] flex-1">
      <p className="text-sm font-medium text-slate-800">{item.activityName}{!item.isRequired && <span className="ml-1 text-xs font-normal text-slate-400">(tùy chọn)</span>}</p>
      <p className="mt-0.5 text-xs text-slate-500">{typeLabels[item.careType] ?? item.careType}{item.targetMinutes ? ` · ${item.targetMinutes} phút` : ""} · {ROLE_LABELS[item.performerRole] ?? item.performerRole}{item.conditionCode ? ` · cụ ${CONDITION_LABELS[item.conditionCode] ?? item.conditionCode}` : ""}</p>
      {item.purpose && <p className="mt-0.5 text-xs text-slate-500">Để: {item.purpose}</p>}
      {item.note && item.status !== "Pending" && <p className="mt-1 text-xs text-slate-600">{item.status === "Skipped" ? "Lý do bỏ qua: " : ""}{item.note}{item.staffName ? ` · ${item.staffName}` : ""}{item.recordedAt ? ` · ${timeLabel(item.recordedAt)}` : ""}</p>}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${statusClass[item.status]}`}>{STATUS_LABELS[item.status]}</span>
      {isToday && !selected.isClosed && selected.canWrite !== false && (item.status === "Pending" || item.status === "Overdue") && <>
      <button type="button" disabled={saving} onClick={() => startRecording(item)} className="rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40">Ghi</button>
      <button type="button" disabled={saving} onClick={() => { setResolveNote(""); setDialog({ kind: "skip", item }); }} className="rounded-lg border px-2.5 py-1 text-xs">Bỏ qua</button>
      </>}
      </div>
      </li>
      ))}</ol>}
      {week && week.items.length > 0 && <details className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
      <summary className="cursor-pointer font-semibold text-slate-700">Tổng kết tuần {new Date(week.weekStart).toLocaleDateString("vi-VN")} – {new Date(week.weekEnd).toLocaleDateString("vi-VN")}</summary>
      <ul className="mt-2 space-y-1">{week.items.map((w) => <li key={w.activityName} className="flex justify-between gap-3"><span>{w.activityName}</span><span className="shrink-0 font-medium">{w.doneSessions}/{w.plannedSessions} buổi · {w.doneMinutes}/{w.plannedMinutes} phút{w.skippedSessions ? ` · bỏ ${w.skippedSessions}` : ""}</span></li>)}</ul>
      </details>}
      </>}
      </section>
    </>
  );
}
