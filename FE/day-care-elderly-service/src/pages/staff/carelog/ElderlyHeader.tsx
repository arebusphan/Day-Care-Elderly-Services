import { Check, Lock } from "lucide-react";
import { GROUP_TYPE_LABEL, label } from "../../../lib/labels";
import { CONDITION_LABELS } from "../../../services/scheduleService";
import { hasAllergy, initialsOf, timeLabel } from "./shared";
import type { CareLogContext } from "./useCareLog";

/** Hồ sơ cụ đang chọn: dính ở đầu vùng cuộn để luôn thấy tên, cảnh báo và nút xác nhận y tế / chốt nhật ký. */
export default function ElderlyHeader({ c }: { c: CareLogContext }) {
  const { selected, day, isToday, saving, runDayAction, setDialog, schedule } = c;
  if (!selected) return null;

  const conditions = (schedule?.chronicConditions ?? []).map((code) => CONDITION_LABELS[code] ?? code);
  const canAct = isToday && !selected.isClosed && selected.canWrite !== false;

  return (
    <section aria-label="Hồ sơ người cao tuổi" className="sticky top-0 z-20 rounded-xl border border-slate-200 bg-white/95 p-4 shadow-sm backdrop-blur">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-700">{initialsOf(selected.fullName)}</span>
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-slate-900">{selected.fullName}</h3>
            <p className="text-sm text-slate-500">
              {selected.mobilityStatus ? `Vận động: ${label(GROUP_TYPE_LABEL, selected.mobilityStatus)}` : "Đã có mặt"}
              {selected.checkInAt ? ` · Đến lúc ${timeLabel(selected.checkInAt)}` : ""}
              {` · ${day?.entries.length ?? 0} ghi nhận`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <ol aria-label="Các bước chốt ngày" className="flex items-center gap-1.5 text-xs font-medium">
            <li className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${selected.isMedicalDone ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
              {selected.isMedicalDone ? <Check aria-hidden className="h-3.5 w-3.5" /> : <span aria-hidden>1</span>}Y tế
            </li>
            <li aria-hidden className="text-slate-300">→</li>
            <li className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${selected.isClosed ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600"}`}>
              {selected.isClosed ? <Lock aria-hidden className="h-3.5 w-3.5" /> : <span aria-hidden>2</span>}Chốt ngày
            </li>
          </ol>
          {canAct && (!selected.isMedicalDone
            ? <button type="button" disabled={saving} onClick={() => void runDayAction("medical")} className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 disabled:opacity-40">Xác nhận y tế xong</button>
            : <button type="button" disabled={saving} onClick={() => setDialog({ kind: "close" })} className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">Chốt nhật ký</button>)}
        </div>
      </div>

      {(hasAllergy(selected.allergies) || conditions.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {hasAllergy(selected.allergies) && <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">Dị ứng: {selected.allergies}</span>}
          {conditions.map((text) => <span key={text} className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">Bệnh nền: {text}</span>)}
        </div>
      )}

      {selected.canWrite === false && <p className="mt-2 text-xs text-amber-700">Cụ không thuộc nhóm bạn phụ trách hôm nay — chỉ xem.</p>}

      {selected.isClosed && isToday
        ? <p className="mt-2 text-xs text-slate-500">Nhật ký hôm nay đã chốt — không ghi thêm được.</p>
        : canAct && <p className="mt-2 text-xs text-slate-500">{selected.isMedicalDone ? "Y tế đã xong. Bấm Chốt nhật ký khi đã ghi nhận đủ." : "Bước 1: xác nhận y tế xong. Sau đó mới chốt được nhật ký."}</p>}
    </section>
  );
}
