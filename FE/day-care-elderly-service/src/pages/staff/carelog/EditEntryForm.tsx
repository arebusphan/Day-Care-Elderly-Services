import { useEffect, useMemo } from "react";
import type { CareLogEntry } from "../../../services/careLogService";
import CareLogMedia from "../../../components/CareLogMedia";
import { filterValidImageFiles, MAX_PHOTOS } from "./shared";
import type { EditingEntry } from "./shared";
import type { CareLogContext } from "./useCareLog";

const pickClass = "inline-flex cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50";
const fieldClass = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal";

/** Form sửa 1 mục của chính mình: nội dung, ảnh, video và lý do bắt buộc */
export default function EditEntryForm({ c, entry, editing }: { c: CareLogContext; entry: CareLogEntry; editing: EditingEntry }) {
  const { saving, setEditing, saveEdit, pickVideo, videoProgress, setError } = c;
  const kept = (entry.photos ?? []).filter((p) => !editing.removeIds.includes(p.photoId));
  const imageCount = kept.filter((p) => p.mediaType !== "Video").length + editing.newPhotos.length;
  const hasVideo = kept.some((p) => p.mediaType === "Video") || editing.newVideo !== null;
  const previews = useMemo(() => editing.newPhotos.map((file) => URL.createObjectURL(file)), [editing.newPhotos]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const addPhotos = (files: FileList | null) => {
    if (!files?.length) return;
    const { valid, hasInvalid } = filterValidImageFiles(files);
    if (hasInvalid) setError("Chỉ nhận ảnh jpg, png, webp, tối đa 5MB/ảnh.");
    const room = MAX_PHOTOS - (imageCount - editing.newPhotos.length);
    setEditing({ ...editing, newPhotos: [...editing.newPhotos, ...valid].slice(0, room) });
  };

  return (
    <form onSubmit={(event) => { event.preventDefault(); void saveEdit(); }} className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3">
      <label className="block text-xs font-medium text-slate-600">Nội dung<textarea autoFocus required maxLength={1000} rows={3} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} className={fieldClass} /></label>
      <label className="block text-xs font-medium text-slate-600">Ghi chú thêm<textarea maxLength={1000} rows={2} value={editing.notes} onChange={(event) => setEditing({ ...editing, notes: event.target.value })} className={fieldClass} /></label>
      <div>
        <p className="text-xs font-medium text-slate-600">Ảnh và video</p>
        <CareLogMedia items={kept} disabled={saving} onRemove={(id) => setEditing({ ...editing, removeIds: [...editing.removeIds, id] })} />
        {previews.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{previews.map((url, i) => <div key={url} className="relative"><img src={url} alt={`Ảnh thêm ${i + 1}`} className="h-20 w-20 rounded-lg object-cover ring-2 ring-sky-300" /><button type="button" disabled={saving} onClick={() => setEditing({ ...editing, newPhotos: editing.newPhotos.filter((_, j) => j !== i) })} className="absolute -right-2 -top-2 rounded-full bg-rose-600 px-1.5 py-0.5 text-xs text-white" aria-label="Bỏ ảnh">×</button></div>)}</div>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {imageCount < MAX_PHOTOS && <label className={pickClass}>+ Thêm ảnh<input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" disabled={saving} onChange={(event) => { addPhotos(event.target.files); event.currentTarget.value = ""; }} /></label>}
          {!hasVideo && <label className={pickClass}>+ Thêm video<input type="file" accept="video/*" className="hidden" disabled={saving} onChange={(event) => { void pickVideo(event.target.files, (file) => setEditing({ ...editing, newVideo: file })); event.currentTarget.value = ""; }} /></label>}
          {editing.newVideo && <span className="text-xs text-slate-500">Video mới: {editing.newVideo.name}{videoProgress != null ? ` · ${videoProgress}%` : ""} <button type="button" disabled={saving} onClick={() => setEditing({ ...editing, newVideo: null })} className="underline">Bỏ</button></span>}
          {editing.removeIds.length > 0 && <span className="text-xs text-rose-600">Sẽ xóa {editing.removeIds.length} tệp khi lưu</span>}
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={editing.internal} onChange={(event) => setEditing({ ...editing, internal: event.target.checked })} />Ghi chú nội bộ, gia đình không xem được</label>
      <label className="block text-xs font-medium text-slate-600">Lý do chỉnh sửa <span className="text-rose-600">*</span><input type="text" required maxLength={500} value={editing.reason} onChange={(event) => setEditing({ ...editing, reason: event.target.value })} placeholder="Ví dụ: ghi nhầm khẩu phần" className={fieldClass} /></label>
      <div className="flex gap-2"><button type="submit" disabled={saving || !editing.description.trim() || !editing.reason.trim()} className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{saving ? "Đang lưu..." : "Lưu sửa"}</button><button type="button" disabled={saving} onClick={() => setEditing(null)} className="rounded-lg border px-3 py-1.5 text-xs">Hủy</button></div>
    </form>
  );
}
