import React from "react";
import { useCareLog } from "./carelog/useCareLog";
import type { VitalsRequest } from "./carelog/shared";
import ElderlyPicker from "./carelog/ElderlyPicker";
import ElderlyHeader from "./carelog/ElderlyHeader";
import SectionNav from "./carelog/SectionNav";
import ScheduleTab from "./carelog/ScheduleTab";
import ServicesTab from "./carelog/ServicesTab";
import JournalTab from "./carelog/JournalTab";
import VitalsTab from "./carelog/VitalsTab";
import MedicationTab from "./carelog/MedicationTab";
import IncidentsTab from "./carelog/IncidentsTab";
import CareLogDialogs from "./carelog/CareLogDialogs";

/** Trang Nhật ký chăm sóc của staff: ghép danh sách cụ, hồ sơ cụ và các tab. Logic nằm ở carelog/useCareLog.ts */
const CareLogView: React.FC<{ onNavigate?: (tab: string) => void; vitalsRequest?: VitalsRequest | null }> = ({ onNavigate, vitalsRequest }) => {
  const c = useCareLog(vitalsRequest);
  const { date, setDate, error, notice } = c;
  return (
    <div className="fh-type space-y-5 xl:grid xl:grid-cols-[56px_minmax(0,1fr)] xl:gap-x-5 xl:gap-y-5 xl:space-y-0">
      <div className="relative z-30 flex flex-wrap items-end gap-3 xl:col-start-2 xl:row-start-1 xl:items-center">
        <div className="mr-auto xl:mr-0"><h2 className="text-lg font-bold text-slate-900">Nhật ký chăm sóc</h2><p className="mt-1 text-sm text-slate-500">Ghi nhận tình trạng và hoạt động của người cao tuổi trong ngày.</p></div>
        <label className="ml-auto text-sm font-medium text-slate-600">Ngày ghi nhận<input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2" /></label>
      </div>

      <SectionNav c={c} variant="rail" />

      <div className="space-y-5 xl:col-start-2 xl:row-start-2">
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
        {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}
        <ElderlyPicker c={c} />
        <ElderlyHeader c={c} />
        <SectionNav c={c} />
        <ScheduleTab c={c} />
        <ServicesTab c={c} />
        <JournalTab c={c} />
        <VitalsTab c={c} />
        <MedicationTab c={c} />
        <IncidentsTab c={c} onOpenReports={onNavigate ? () => onNavigate("incidents") : undefined} />
      </div>

      <CareLogDialogs c={c} />
    </div>
  );
};

export default CareLogView;
