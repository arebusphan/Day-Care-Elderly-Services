import type { CareLogEntry } from "../../../services/careLogService";
import CareLogDataDetails from "../../../components/CareLogDataDetails";
import CareLogMedia from "../../../components/CareLogMedia";
import EditEntryForm from "./EditEntryForm";
import { localDate, MANUAL_TYPES, typeLabels, MAX_PHOTOS, timeLabel, EDITABLE_TYPES } from "./shared";
import type { CareLogContext } from "./useCareLog";

export default function JournalTab({ c }: { c: CareLogContext }) {
  const { activeSection, linkActivity, setLinkActivity, date, submit, careType, setCareType, description, setDescription, notes, setNotes, saving, pendingPhotos, addPendingPhotos, photoPreviews, setPendingPhotos, pickVideo, setPendingVideo, pendingVideo, videoProgress, videoPreview, internal, setInternal, selectedId, loadingDay, selected, journalEntries, isToday, user, editing, setEditing } = c;
  return (
    <>
      <section className={`rounded-xl border border-t-4 border-slate-200 !border-t-sky-500 bg-white p-4 ${activeSection === "journal" && c.selected?.canWrite !== false ? "" : "hidden"}`}>
      <h3 className="-mx-4 -mt-4 mb-1 rounded-t-lg bg-sky-50 px-4 py-3 font-semibold text-sky-900">Thêm ghi nhận</h3>
      {linkActivity && linkActivity.careType !== "VITALS" && <p className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-teal-50 px-3 py-2 text-xs text-teal-800">Đang ghi cho hoạt động trong lịch: <b>{linkActivity.startTime} {linkActivity.activityName}</b><button type="button" onClick={() => setLinkActivity(null)} className="underline">Bỏ gắn</button></p>}
      {date !== localDate() ? <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Chỉ xem được lịch sử của ngày đã qua; thao tác ghi nhận dành cho hôm nay.</p> : <form onSubmit={submit} className="mt-3 grid gap-3 md:grid-cols-2">
      <label className="text-sm font-medium text-slate-700">Loại chăm sóc<select value={careType} onChange={(event) => setCareType(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2">{MANUAL_TYPES.map((key) => <option key={key} value={key}>{typeLabels[key]}</option>)}</select></label>
      <div className="hidden md:block" />
      <label className="text-sm font-medium text-slate-700 md:col-span-2">Nội dung<textarea required maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} rows={3} placeholder="Ví dụ: Ăn hết 80% khẩu phần, tinh thần vui vẻ..." className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
      <label className="text-sm font-medium text-slate-700 md:col-span-2">Ghi chú thêm<textarea maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} placeholder="Thông tin bổ sung (không bắt buộc)" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
      <div className="md:col-span-2">
      <p className="text-sm font-medium text-slate-700">Ảnh (không bắt buộc, tối đa {MAX_PHOTOS} ảnh)</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
      <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">📷 Chụp ảnh<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden" disabled={saving || pendingPhotos.length >= MAX_PHOTOS} onChange={(event) => { addPendingPhotos(event.target.files); event.currentTarget.value = ""; }} /></label>
      <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">🖼 Chọn ảnh<input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" disabled={saving || pendingPhotos.length >= MAX_PHOTOS} onChange={(event) => { addPendingPhotos(event.target.files); event.currentTarget.value = ""; }} /></label>
      {pendingPhotos.length > 0 && <span className="text-xs text-slate-500">{pendingPhotos.length} ảnh sẽ tải lên khi lưu</span>}
      </div>
      {pendingPhotos.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{photoPreviews.map((url, i) => <div key={url} className="relative"><img src={url} alt={`Ảnh chọn ${i + 1}`} className="h-20 w-20 rounded-lg object-cover ring-1 ring-slate-200" /><button type="button" onClick={() => setPendingPhotos((current) => current.filter((_, j) => j !== i))} disabled={saving} className="absolute -right-2 -top-2 rounded-full bg-rose-600 px-1.5 py-0.5 text-xs text-white" aria-label="Bỏ ảnh">×</button></div>)}</div>}
      </div>
      <div className="md:col-span-2">
      <p className="text-sm font-medium text-slate-700">Video gửi gia đình (không bắt buộc, 1 video, tối đa 60 giây)</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
      <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">🎥 Quay video<input type="file" accept="video/*" capture="environment" className="hidden" disabled={saving} onChange={(event) => { void pickVideo(event.target.files, setPendingVideo); event.currentTarget.value = ""; }} /></label>
      <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">🎞 Chọn video<input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" disabled={saving} onChange={(event) => { void pickVideo(event.target.files, setPendingVideo); event.currentTarget.value = ""; }} /></label>
      {pendingVideo && <span className="text-xs text-slate-500">Video sẽ tải lên khi lưu{videoProgress != null ? ` · ${videoProgress}%` : ""}</span>}
      </div>
      {videoPreview && <div className="relative mt-2 w-full max-w-sm"><video src={videoPreview} controls playsInline className="w-full rounded-lg bg-black ring-1 ring-slate-200" /><button type="button" onClick={() => setPendingVideo(null)} disabled={saving} className="absolute -right-2 -top-2 rounded-full bg-rose-600 px-1.5 py-0.5 text-xs text-white" aria-label="Bỏ video">×</button></div>}
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-600 md:col-span-2"><input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)} className="rounded border-slate-300 text-teal-600" />Ghi chú nội bộ, gia đình không xem được</label>
      <div className="md:col-span-2"><button type="submit" disabled={!selectedId || !description.trim() || saving || loadingDay} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Đang lưu..." : "Lưu ghi nhận"}</button></div>
      </form>}
      </section>
      
      <section className={`overflow-hidden rounded-xl border border-t-4 border-slate-200 !border-t-sky-500 bg-white ${activeSection === "journal" ? "" : "hidden"}`}>
      <div className="border-b border-sky-100 bg-sky-50 px-4 py-3"><h3 className="font-semibold text-sky-900">Lịch sử trong ngày</h3></div>
      {loadingDay ? <p className="p-4 text-sm text-slate-500">Đang tải carelog...</p> : !selected ? <p className="p-4 text-sm text-slate-500">Chọn người cao tuổi để xem nhật ký.</p> : journalEntries.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">Chưa có ghi nhận cho ngày này.</p> :
      <ol className="divide-y divide-slate-100">{[...journalEntries].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)).map((entry: CareLogEntry) => <li key={entry.careLogId} className="px-4 py-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-800">{typeLabels[entry.careType] ?? entry.careType}</span>{entry.isInternal && <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">Nội bộ</span>}</div><div className="flex items-center gap-2"><time className="text-xs text-slate-500">{timeLabel(entry.recordedAt)}</time>{isToday && !selected.isClosed && entry.staffId === user?.userId && EDITABLE_TYPES.includes(entry.careType) && editing?.id !== entry.careLogId && <button type="button" disabled={saving} onClick={() => setEditing({ id: entry.careLogId, description: entry.description, notes: entry.notes ?? "", internal: entry.isInternal, reason: "", removeIds: [], newPhotos: [], newVideo: null })} className="rounded-lg border px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">Sửa</button>}</div></div>{editing?.id === entry.careLogId ? <EditEntryForm c={c} entry={entry} editing={editing} /> : <><p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{entry.description}</p>{entry.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{entry.notes}</p>}</>}<CareLogDataDetails data={entry.data} /><p className="mt-2 text-xs text-slate-400">Ghi bởi {entry.staffName || "Nhân viên"}</p>{entry.editedAt && <p className="mt-0.5 text-xs text-amber-700">✎ Đã sửa lúc {timeLabel(entry.editedAt)} · Lý do: {entry.editReason}</p>}{editing?.id !== entry.careLogId && <CareLogMedia items={entry.photos ?? []} />}</li>)}</ol>}
      </section>
    </>
  );
}
