import { AlertTriangle, CalendarClock, HeartPulse, NotebookPen, Pill, Receipt } from "lucide-react";
import type { CareLogContext } from "./useCareLog";

/** tiles: lưới 3 cột (màn nhỏ). rail: dải icon dọc bên phải (màn xl), rê chuột mới hiện tên */
const THEME = {
  schedule: { idle: "bg-teal-50 text-teal-700 hover:bg-teal-100", active: "bg-teal-600 text-white shadow-sm", badge: "text-teal-700 ring-1 ring-teal-600" },
  journal: { idle: "bg-sky-50 text-sky-700 hover:bg-sky-100", active: "bg-sky-600 text-white shadow-sm", badge: "text-sky-700 ring-1 ring-sky-600" },
  health: { idle: "bg-pink-50 text-pink-700 hover:bg-pink-100", active: "bg-pink-600 text-white shadow-sm", badge: "text-pink-700 ring-1 ring-pink-600" },
  medication: { idle: "bg-violet-50 text-violet-700 hover:bg-violet-100", active: "bg-violet-600 text-white shadow-sm", badge: "text-violet-700 ring-1 ring-violet-600" },
  incidents: { idle: "bg-red-50 text-red-700 hover:bg-red-100", active: "bg-red-600 text-white shadow-sm", badge: "text-red-700 ring-1 ring-red-600" },
  additional: { idle: "bg-amber-50 text-amber-700 hover:bg-amber-100", active: "bg-amber-600 text-white shadow-sm", badge: "text-amber-700 ring-1 ring-amber-600" },
} as const;

export default function SectionNav({ c, variant = "tiles" }: { c: CareLogContext; variant?: "tiles" | "rail" }) {
  const { schedule, journalEntries, vitalsToday, doses, selectedId, incidents, additionalServices, setActiveSection, activeSection } = c;
  return (
    <>
      <nav aria-label={variant === "rail" ? "Mục care log (thu gọn)" : "Mục care log"} className={variant === "rail" ? "sticky top-4 z-30 hidden flex-col xl:col-start-1 xl:row-start-2 items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white py-2 xl:flex" : "grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-white p-2 xl:hidden"}>
      {([["schedule", "Lịch hôm nay", CalendarClock, schedule ? `${schedule.doneCount}/${schedule.requiredCount}` : "–"], ["journal", "Nhật ký", NotebookPen, journalEntries.length], ["health", "Chỉ số", HeartPulse, vitalsToday.length], ["medication", "Thuốc", Pill, doses.filter((dose) => selectedId === null || dose.elderlyId === selectedId).length], ["incidents", "Sự cố", AlertTriangle, incidents.filter((incident) => selectedId === null || incident.elderlyId === selectedId).length], ["additional", "Dịch vụ / thu tiền", Receipt, additionalServices.filter((service) => !service.isRecorded || service.paymentStatus === "Pending").length]] as const).map(([key, text, Icon, count]) => variant === "rail" ? <button key={key} type="button" onClick={() => setActiveSection(key)} aria-current={activeSection === key ? "page" : undefined} aria-label={`${text} (${count})`} className={`group relative flex h-10 w-10 items-center justify-center rounded-lg transition ${activeSection === key ? THEME[key].active : THEME[key].idle}`}><Icon aria-hidden className="h-5 w-5" /><span aria-hidden className={`absolute -right-1 -top-1 min-w-[16px] rounded-full px-1 text-center text-[10px] font-semibold leading-4 ${activeSection === key ? `bg-white ${THEME[key].badge}` : key === "incidents" && Number(count) > 0 ? "bg-rose-100 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{count}</span><span role="tooltip" className="pointer-events-none absolute left-full top-1/2 z-40 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{text}</span></button> : <button key={key} type="button" onClick={() => setActiveSection(key)} aria-current={activeSection === key ? "page" : undefined} className={`flex flex-col items-center gap-1 rounded-lg px-2 py-2.5 text-sm font-semibold transition ${activeSection === key ? THEME[key].active : THEME[key].idle}`}><Icon aria-hidden className="h-5 w-5" /><span className="text-center leading-tight">{text}<span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-xs ${activeSection === key ? "bg-white/20" : "bg-white"}`}>{count}</span></span></button>)}
      </nav>
    </>
  );
}
