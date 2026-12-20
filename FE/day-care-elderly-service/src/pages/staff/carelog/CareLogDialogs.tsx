import type { CareLogContext } from "./useCareLog";

export default function CareLogDialogs({ c }: { c: CareLogContext }) {
  const { dialog, saving, setDialog, selected, runDayAction, skipActivity, resolveNote, setResolveNote } = c;
  return (
    <>
      {dialog && <div role="dialog" aria-modal="true" aria-labelledby="carelog-dialog-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => !saving && setDialog(null)}>
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl" onClick={(event) => event.stopPropagation()}>
      {dialog.kind === "close" ? <>
      <h3 id="carelog-dialog-title" className="text-base font-bold text-slate-900">Chốt nhật ký chăm sóc hôm nay?</h3>
      <p className="mt-2 text-sm text-slate-600">Chốt care log của <b>{selected?.fullName}</b>. Sau khi chốt sẽ không ghi thêm được trong ngày.</p>
      <div className="mt-5 flex justify-end gap-2">
      <button type="button" disabled={saving} onClick={() => setDialog(null)} className="rounded-lg border px-4 py-2 text-sm font-medium text-slate-700">Hủy</button>
      <button type="button" disabled={saving} onClick={() => void runDayAction("close")} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Đang chốt..." : "Chốt care log"}</button>
      </div>
      </> : <form onSubmit={(event) => { event.preventDefault(); void skipActivity(); }}>
      <h3 id="carelog-dialog-title" className="text-base font-bold text-slate-900">Bỏ qua hoạt động</h3>
      <p className="mt-1 text-sm text-slate-600">{dialog.item.startTime} · {dialog.item.activityName}</p>
      <label className="mt-4 block text-sm font-medium text-slate-700">Lý do (gia đình xem được)<textarea autoFocus required maxLength={1000} rows={3} value={resolveNote} onChange={(event) => setResolveNote(event.target.value)} placeholder="Ví dụ: Đường huyết 17,2 mmol/L nên không cho tập" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
      <div className="mt-5 flex justify-end gap-2">
      <button type="button" disabled={saving} onClick={() => setDialog(null)} className="rounded-lg border px-4 py-2 text-sm font-medium text-slate-700">Hủy</button>
      <button type="submit" disabled={saving || !resolveNote.trim()} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Đang lưu..." : "Bỏ qua"}</button>
      </div>
      </form>}
      </div>
      </div>}
    </>
  );
}
