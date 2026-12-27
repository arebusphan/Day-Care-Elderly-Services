import TodayActivities from "./carelog/TodayActivities";
import type { VitalsRequest } from "./carelog/shared";

/** Mục "Ghi nhanh hôm nay": ghi care log theo hoạt động trong lịch cho nhiều cụ một lượt */
export default function QuickLogView({ onVitals }: { onVitals: (request: VitalsRequest) => void }) {
  return (
    <div className="fh-type space-y-5">
      <div><h2 className="text-lg font-bold text-slate-900">Ghi nhanh hôm nay</h2><p className="mt-1 text-sm text-slate-500">Bấm vào cụ dưới từng hoạt động trong lịch hôm nay để ghi.</p></div>
      <TodayActivities onVitals={(elderlyId, item) => onVitals({ elderlyId, item })} />
    </div>
  );
}
