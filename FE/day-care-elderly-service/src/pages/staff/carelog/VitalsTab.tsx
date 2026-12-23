import CareLogDataDetails from "../../../components/CareLogDataDetails";
import { localDate, timeLabel } from "./shared";
import type { CareLogContext } from "./useCareLog";

export default function VitalsTab({ c }: { c: CareLogContext }) {
  const { activeSection, linkActivity, setLinkActivity, handleVitals, saving, selectedId, date, vitalsToday } = c;
  return (
    <>
      <section className={`rounded-xl border border-t-4 border-slate-200 !border-t-pink-500 bg-white p-4 ${activeSection === "health" && c.selected?.canWrite !== false ? "" : "hidden"}`}>
      <div className="-mx-4 -mt-4 mb-1 rounded-t-lg bg-pink-50 px-4 py-3"><h3 className="font-semibold text-pink-900">Đo chỉ số sức khỏe</h3><p className="mt-1 text-xs text-slate-500">Chỉ số vượt ngưỡng sẽ tự tạo cảnh báo và thông báo cho gia đình.</p></div>
      {linkActivity?.careType === "VITALS" && <p className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-teal-50 px-3 py-2 text-xs text-teal-800">Đang ghi cho hoạt động trong lịch: <b>{linkActivity.startTime} {linkActivity.activityName}</b><button type="button" onClick={() => setLinkActivity(null)} className="underline">Bỏ gắn</button></p>}
      <form onSubmit={handleVitals} className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[["systolicBp", "Huyết áp tâm thu (mmHg)", "Bình thường: 90–139"], ["diastolicBp", "Huyết áp tâm trương (mmHg)", "Bình thường: 60–89"], ["heartRate", "Nhịp tim (lần/phút)", "Bình thường: 50–109"], ["spO2", "SpO₂ (%)", "Bình thường: từ 95"], ["temperature", "Nhiệt độ (°C)", "Bình thường: 35,5–37,4"], ["bloodGlucose", "Đường huyết (mmol/L)", "Bình thường: 3,9–11,0"]].map(([name, label, hint]) => <label key={name} className="text-sm font-medium text-slate-700">{label}<span className="ml-2 text-xs font-normal text-emerald-700">{hint}</span><input name={name} type="number" min={name === "systolicBp" ? 40 : name === "diastolicBp" ? 20 : name === "heartRate" ? 20 : name === "spO2" ? 50 : name === "temperature" ? 30 : 0.5} max={name === "systolicBp" ? 300 : name === "diastolicBp" ? 200 : name === "heartRate" ? 250 : name === "spO2" ? 100 : name === "temperature" ? 45 : 40} step={name === "temperature" || name === "bloodGlucose" ? "0.1" : "1"} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>)}
      <label className="text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-3">Ghi chú<textarea name="notes" maxLength={1000} rows={2} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
      <button type="submit" disabled={saving || !selectedId || date !== localDate()} className="w-fit rounded-lg bg-pink-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Lưu chỉ số</button>
      </form>
      <div className="mt-5 border-t border-slate-100 pt-4">
      <h4 className="text-sm font-semibold text-slate-800">Các lần đo trong ngày ({vitalsToday.length})</h4>
      {vitalsToday.length === 0 ? <p className="py-4 text-center text-sm text-slate-500">Chưa có lần đo nào trong ngày này.</p> :
      <ol className="mt-2 space-y-3">{vitalsToday.map((entry) => <li key={entry.careLogId} className="rounded-lg border border-l-4 border-pink-100 !border-l-pink-400 bg-pink-50/40 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium text-slate-800">{entry.description}</p><time className="text-xs text-slate-500">{timeLabel(entry.recordedAt)}</time></div>{entry.notes && <p className="mt-1 text-sm text-slate-600">{entry.notes}</p>}<CareLogDataDetails data={entry.data} /><p className="mt-2 text-xs text-slate-400">Đo bởi {entry.staffName || "Nhân viên"}</p></li>)}</ol>}
      </div>
      </section>
    </>
  );
}
