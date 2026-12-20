import careLogService from "../../../services/careLogService";
import { DOSE_ACTION_LABEL } from "./shared";
import type { CareLogContext } from "./useCareLog";

export default function MedicationTab({ c }: { c: CareLogContext }) {
  const { activeSection, refreshExtras, doses, selectedId, doseNotes, setDoseNotes, saving, setSaving, setError, setNotice, refreshDay } = c;
  return (
    <>
      <section className={`rounded-xl border border-slate-200 bg-white p-4 ${activeSection === "medication" ? "" : "hidden"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-slate-800">Thuốc hôm nay</h3><p className="mt-1 text-xs text-slate-500">"Đã uống" sẽ báo gia đình. "Từ chối" / "Thiếu thuốc" bắt buộc ghi lý do và cũng báo gia đình.</p></div><button type="button" onClick={() => void refreshExtras()} className="rounded-lg border px-3 py-1.5 text-xs font-medium text-slate-600">Làm mới</button></div>
      {doses.filter((dose) => selectedId === null || dose.elderlyId === selectedId).length === 0 ? <p className="py-5 text-center text-sm text-slate-500">Không có liều thuốc hôm nay cho người đang chọn.</p> : <div className="mt-3 space-y-3">{doses.filter((dose) => selectedId === null || dose.elderlyId === selectedId).map((dose) => <article key={dose.medicationRecordId} className="rounded-lg border border-slate-200 p-3"><div className="flex flex-wrap justify-between gap-2"><div><p className="font-medium text-slate-800">{dose.medicationName} · {dose.dosage}</p><p className="text-xs text-slate-500">{dose.elderlyName} · {new Date(dose.scheduledAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}{dose.instructions ? ` · ${dose.instructions}` : ""}</p></div><span className="rounded-full bg-slate-100 px-2 py-1 text-xs">{dose.statusLabel || dose.status}</span></div>{dose.status.toLowerCase() === "pending" && <div className="mt-3 flex flex-wrap gap-2"><input value={doseNotes[dose.medicationRecordId] ?? ""} onChange={(event) => setDoseNotes((current) => ({ ...current, [dose.medicationRecordId]: event.target.value }))} placeholder="Lý do nếu từ chối / thiếu thuốc" className="min-w-56 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />{(["Given", "Refused", "Missed"] as const).map((status) => <button key={status} type="button" disabled={saving || (status !== "Given" && !doseNotes[dose.medicationRecordId]?.trim())} onClick={async () => { setSaving(true); setError(""); try { await careLogService.updateDose(dose.medicationRecordId, status, doseNotes[dose.medicationRecordId]); setNotice(`Đã cập nhật thuốc: ${DOSE_ACTION_LABEL[status]}.`); await refreshDay(dose.elderlyId); } catch (err: any) { setError(err?.response?.data?.message || "Không cập nhật được liều thuốc."); } finally { setSaving(false); } }} className="rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-40">{DOSE_ACTION_LABEL[status]}</button>)}</div>}</article>)}</div>}
      </section>
    </>
  );
}
