import { incidentStatusLabels, incidentTypeLabels, severityLabels } from "../../../lib/careLogLabels";
import IncidentDetailDialog from "../../center/IncidentDetailDialog";
import type { CareLogContext } from "./useCareLog";

export default function IncidentsTab({ c }: { c: CareLogContext }) {
  const { activeSection, incidents, selectedId, openIncidentDetail, saving, refreshExtras, activeIncidentDetail, setActiveIncidentDetail } = c;
  return (
    <>
      <section className={`rounded-xl border border-t-4 border-slate-200 !border-t-red-500 bg-white p-4 ${activeSection === "incidents" ? "" : "hidden"}`}>
      <div className="-mx-4 -mt-4 mb-1 rounded-t-lg bg-red-50 px-4 py-3"><h3 className="font-semibold text-red-900">Sự cố / cảnh báo trong 30 ngày gần nhất</h3>
      <p className="mt-1 text-xs text-slate-500">Tab này chỉ để xem. Muốn báo sự cố mới hoặc xử lý sự cố, vào mục <b>Báo cáo sự cố</b> ở menu bên trái.</p></div>
      <div className="mt-4 space-y-3">{incidents.filter((incident) => selectedId === null || incident.elderlyId === selectedId).length === 0 ? <p className="py-4 text-center text-sm text-slate-500">Không có sự cố trong 30 ngày gần nhất.</p> : incidents.filter((incident) => selectedId === null || incident.elderlyId === selectedId).map((incident) => <article key={incident.incidentId} className="rounded-lg border border-l-4 border-rose-100 !border-l-red-500 bg-rose-50/50 p-3">
      <div className="flex flex-wrap justify-between gap-2"><p className="font-medium text-slate-800">{incidentTypeLabels[incident.incidentType] ?? incident.incidentType} · {incident.elderlyName}</p><span className="text-xs font-semibold text-rose-700">Mức {(severityLabels[incident.severity] ?? incident.severity).toLowerCase()} · {incidentStatusLabels[incident.status] ?? incident.status}</span></div>
      <p className="mt-1 text-sm text-slate-700">{incident.description}</p>
      <p className="mt-1 text-xs text-slate-500">Xảy ra {new Date(incident.occurredAt).toLocaleString("vi-VN")} · Báo bởi {incident.reportedByName}{(incident.supplyChargeAmount ?? 0) > 0 ? ` · Phí vật tư: ${incident.supplyChargeAmount!.toLocaleString("vi-VN")} đ` : ""}</p>
      {incident.photoUrls && incident.photoUrls.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{incident.photoUrls.map((url) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Ảnh sự cố" className="h-14 w-14 rounded-md border object-cover" /></a>)}</div>}
      {incident.medicalDecisionLabel && <p className="mt-1.5 rounded bg-teal-50 border border-teal-200 px-2.5 py-1.5 text-xs text-teal-900"><b>{incident.medicalDecision === "TransferHospital" ? (incident.decisionByName ? `Bác sĩ duyệt chuyển viện (${incident.decisionByName}):` : "Chờ Bác sĩ duyệt chuyển viện:") : "Hướng xử lý:"}</b> {incident.medicalDecisionLabel}{incident.decisionNotes ? ` — ${incident.decisionNotes}` : ""}</p>}
      {incident.resolutionNotes && <p className="mt-2 rounded-lg bg-white p-2 text-xs text-slate-600">Kết quả xử lý: {incident.resolutionNotes}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={saving} onClick={() => void openIncidentDetail(incident.incidentId, "supplies")} className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50">Vật tư &amp; Ảnh</button>
      <button type="button" disabled={saving} onClick={() => void openIncidentDetail(incident.incidentId, "handling")} className="rounded-lg border bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">Quyết định Y tế / Chi tiết</button>
      </div>
      </article>)}</div>
      </section>
      
      <IncidentDetailDialog
      incident={activeIncidentDetail?.report ?? null}
      defaultTab={activeIncidentDetail?.tab}
      onClose={() => setActiveIncidentDetail(null)}
      onChanged={(updated) => {
      setActiveIncidentDetail((cur) => cur ? { ...cur, report: updated } : null);
      void refreshExtras();
      }}
      />
    </>
  );
}
