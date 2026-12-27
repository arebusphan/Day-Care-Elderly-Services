import { useCallback, useEffect, useState } from "react";
import careLogService from "../../../services/careLogService";
import type { TodayActivity } from "../../../services/careLogService";
import type { ScheduleItem } from "../../../services/scheduleService";
import { useLiveRefresh } from "../../../services/useLiveRefresh";
import { errorMessage, filterValidImageFiles, MANUAL_TYPES, MAX_PHOTOS, timeLabel, typeLabels } from "./shared";

type Person = TodayActivity["elderly"][number];
type Draft = { text?: string; photos?: File[] };
/** Ô đang mở: 1 cụ, hoặc ghi chung cho nhiều cụ của 1 hoạt động */
type Open = { key: string; elderlyId: number } | { key: string; group: true; excluded: number[] };

const QUICK: Record<string, string[]> = {
  MEAL: ["Ăn hết khẩu phần", "Ăn được một nửa", "Ăn ít"],
  NAP: ["Ngủ ngon", "Ngủ ít", "Không ngủ"],
  HYGIENE: ["Đã vệ sinh sạch sẽ", "Cần hỗ trợ"],
  MOOD: ["Vui vẻ", "Bình thường", "Buồn, ít nói"],
  ACTIVITY: ["Tham gia tích cực", "Tham gia một phần", "Không tham gia"],
  NOTE: ["Ổn định, không có gì bất thường"],
};

const keyOf = (a: TodayActivity) => `${a.startTime}|${a.endTime}|${a.activityName}|${a.careType}`;
const isOpen = (p: Person) => p.status === "Pending" || p.status === "Overdue";
const canRecord = (p: Person) => isOpen(p) && p.checkedIn && !p.isClosed;
const words = (name: string) => name.trim().split(/\s+/);
const initials = (name: string) => { const w = words(name); return `${w[0][0]}${w.length > 1 ? w[w.length - 1][0] : ""}`.toUpperCase(); };
const btn = "rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const primary = "rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50";

function statusText(p: Person) {
  if (p.status === "Done") return "Đã ghi";
  if (p.status === "Skipped") return "Đã bỏ qua";
  if (!p.checkedIn) return "Chưa check-in";
  if (p.isClosed) return "Đã chốt ngày";
  return p.status === "Overdue" ? "Quá giờ" : "Chờ ghi";
}

function avatarClass(p: Person) {
  if (p.status === "Done") return "border-2 border-emerald-400 bg-emerald-50 text-emerald-700";
  if (p.status === "Skipped") return "border-2 border-slate-300 bg-slate-100 text-slate-500";
  if (!canRecord(p)) return "border border-dashed border-slate-300 bg-white text-slate-400";
  return "border-2 border-transparent bg-amber-100 text-amber-800";
}

/** Ghi nhanh hôm nay: mỗi hoạt động có hàng avatar các cụ, bấm cụ nào ghi cụ đó */
export default function TodayActivities({ onVitals }: { onVitals: (elderlyId: number, item: ScheduleItem) => void }) {
  const [activities, setActivities] = useState<TodayActivity[]>([]);
  const [opened, setOpened] = useState<Open | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [skipReason, setSkipReason] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setActivities(await careLogService.getTodayActivities()); }
    catch (err: any) { setError(errorMessage(err, "Không tải được hoạt động hôm nay.")); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["health", "attendance"], () => { void load(); });

  const draftKey = (key: string, id: number | "group") => `${key}#${id}`;
  const patch = (k: string, value: Draft) => setDrafts((current) => ({ ...current, [k]: { ...current[k], ...value } }));
  const reset = () => { setSkipReason(null); setError(""); setNotice(""); };

  const pick = (activity: TodayActivity, person: Person) => {
    reset();
    if (activity.careType === "VITALS" && canRecord(person)) {
      onVitals(person.elderlyId, { packageActivityId: person.packageActivityId, activityName: activity.activityName, startTime: activity.startTime, endTime: activity.endTime, careType: "VITALS" } as ScheduleItem);
      return;
    }
    const key = keyOf(activity);
    setOpened((current) => current && current.key === key && "elderlyId" in current && current.elderlyId === person.elderlyId ? null : { key, elderlyId: person.elderlyId });
  };

  /** Sau khi ghi xong 1 cụ: nhảy sang cụ chưa ghi kế tiếp của cùng hoạt động */
  const moveNext = (activity: TodayActivity, doneId: number) => {
    const at = activity.elderly.findIndex((p) => p.elderlyId === doneId);
    const next = [...activity.elderly.slice(at + 1), ...activity.elderly.slice(0, at)].find(canRecord);
    setSkipReason(null);
    setOpened(next ? { key: keyOf(activity), elderlyId: next.elderlyId } : null);
  };

  const record = async (activity: TodayActivity, people: Person[], text: string, photos: File[] = []) => {
    const careType = MANUAL_TYPES.includes(activity.careType) ? activity.careType : "NOTE";
    const failed: string[] = [];
    const saved: number[] = [];
    for (const person of people) {
      try {
        const entry = await careLogService.addEntry(person.elderlyId, { careType, description: text, isInternal: false, packageActivityId: person.packageActivityId });
        saved.push(person.elderlyId);
        if (photos.length) {
          try { await careLogService.uploadPhotos(entry.careLogId, photos); }
          catch (err: any) { failed.push(`${person.fullName}: đã lưu nhưng tải ảnh lỗi (${errorMessage(err, "thêm lại bằng nút Sửa ở Nhật ký")})`); }
        }
      } catch (err: any) { failed.push(`${person.fullName}: ${errorMessage(err, "không lưu được")}`); }
    }
    await load();
    if (failed.length) setError(failed.join(" · "));
    return saved;
  };

  const saveOne = async (activity: TodayActivity, person: Person, text: string) => {
    if (saving || !text.trim()) return;
    const k = draftKey(keyOf(activity), person.elderlyId);
    setSaving(true); setError(""); setNotice("");
    const saved = await record(activity, [person], text.trim(), drafts[k]?.photos);
    if (saved.length) {
      patch(k, { text: "", photos: [] });
      setNotice(`Đã ghi cho ${person.fullName}.`);
      moveNext(activity, person.elderlyId);
    }
    setSaving(false);
  };

  const saveGroup = async (activity: TodayActivity, people: Person[]) => {
    const k = draftKey(keyOf(activity), "group");
    const text = drafts[k]?.text?.trim();
    if (saving || !text || people.length === 0) return;
    setSaving(true); setError(""); setNotice("");
    const saved = await record(activity, people, text);
    if (saved.length) {
      patch(k, { text: "" });
      setNotice(`Đã ghi "${activity.activityName}" cho ${saved.length} cụ.`);
      setOpened(null);
    }
    setSaving(false);
  };

  const skip = async (activity: TodayActivity, person: Person) => {
    if (saving || !skipReason?.trim()) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await careLogService.addEntry(person.elderlyId, { careType: "SKIP", description: skipReason.trim(), isInternal: false, packageActivityId: person.packageActivityId });
      await load();
      setNotice(`Đã bỏ qua hoạt động cho ${person.fullName}.`);
      moveNext(activity, person.elderlyId);
    } catch (err: any) { setError(errorMessage(err, "Không bỏ qua được hoạt động.")); }
    finally { setSaving(false); }
  };

  const personPanel = (activity: TodayActivity, person: Person) => {
    const k = draftKey(keyOf(activity), person.elderlyId);
    const draft = drafts[k] ?? {};
    return (
      <div className="mt-3 border-t border-slate-100 pt-3">
        <p className="text-xs text-slate-500"><span className="font-semibold text-slate-700">{person.fullName}</span> · {statusText(person)}{person.recordedAt ? ` ${timeLabel(person.recordedAt)}` : ""}{person.allergies && !/^không/i.test(person.allergies.trim()) ? <span className="text-rose-600"> · Dị ứng: {person.allergies}</span> : null}</p>
        {!canRecord(person) ? <p className="mt-1.5 text-sm text-slate-700">{isOpen(person) ? "Chưa ghi được cho cụ này." : `${person.status === "Skipped" ? "Lý do bỏ qua: " : ""}${person.note ?? ""}`}</p> : <>
          <input autoFocus key={k} type="text" maxLength={1000} aria-label={`Nội dung cho ${person.fullName}`} value={draft.text ?? ""} onChange={(event) => patch(k, { text: event.target.value })}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void saveOne(activity, person, draft.text ?? ""); } }}
            placeholder={`Nội dung cho cụ ${words(person.fullName).at(-1)}, Enter để lưu`} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {(QUICK[activity.careType] ?? QUICK.NOTE).map((text) => <button key={text} type="button" disabled={saving} onClick={() => void saveOne(activity, person, text)} title="Bấm là lưu ngay" className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 disabled:opacity-50">{text}</button>)}
            <span className="flex-1" />
            <label className={`${btn} cursor-pointer`}>📷 {draft.photos?.length ? `${draft.photos.length} ảnh` : "Ảnh"}<input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" disabled={saving} onChange={(event) => { if (event.target.files?.length) { const { valid, hasInvalid } = filterValidImageFiles(event.target.files); if (hasInvalid) setError("Chỉ nhận ảnh jpg, png, webp, tối đa 5MB/ảnh."); patch(k, { photos: [...(draft.photos ?? []), ...valid].slice(0, MAX_PHOTOS) }); } event.currentTarget.value = ""; }} /></label>
            {!!draft.photos?.length && <button type="button" disabled={saving} onClick={() => patch(k, { photos: [] })} className="text-xs text-slate-500 underline">Bỏ ảnh</button>}
            <button type="button" disabled={saving} onClick={() => setSkipReason(skipReason === null ? "" : null)} className={btn}>Bỏ qua</button>
            <button type="button" disabled={saving || !draft.text?.trim()} onClick={() => void saveOne(activity, person, draft.text ?? "")} className={primary}>{saving ? "Đang lưu..." : "Lưu"}</button>
          </div>
          {skipReason !== null && <div className="mt-2 flex flex-wrap gap-2 rounded-lg bg-slate-50 p-2">
            <input autoFocus type="text" maxLength={1000} aria-label="Lý do bỏ qua" value={skipReason} onChange={(event) => setSkipReason(event.target.value)} placeholder="Lý do bỏ qua (gia đình xem được)" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
            <button type="button" disabled={saving || !skipReason.trim()} onClick={() => void skip(activity, person)} className={btn}>Xác nhận bỏ qua</button>
          </div>}
        </>}
      </div>
    );
  };

  const groupPanel = (activity: TodayActivity, excluded: number[]) => {
    const key = keyOf(activity);
    const k = draftKey(key, "group");
    const waiting = activity.elderly.filter(canRecord);
    const chosen = waiting.filter((p) => !excluded.includes(p.elderlyId));
    return (
      <div className="mt-3 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap gap-2">{waiting.map((p) => { const on = !excluded.includes(p.elderlyId); return <button key={p.elderlyId} type="button" aria-pressed={on} onClick={() => setOpened({ key, group: true, excluded: on ? [...excluded, p.elderlyId] : excluded.filter((id) => id !== p.elderlyId) })} className={`rounded-full border px-3 py-1 text-xs font-medium ${on ? "border-teal-300 bg-teal-50 text-teal-800" : "border-slate-200 bg-white text-slate-400 line-through"}`}>{p.fullName}</button>; })}</div>
        <input autoFocus type="text" maxLength={1000} aria-label="Nội dung chung" value={drafts[k]?.text ?? ""} onChange={(event) => patch(k, { text: event.target.value })}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void saveGroup(activity, chosen); } }}
          placeholder="Nội dung ghi chung cho các cụ đang chọn" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <div className="mt-2 flex justify-end"><button type="button" disabled={saving || !drafts[k]?.text?.trim() || chosen.length === 0} onClick={() => void saveGroup(activity, chosen)} className={primary}>{saving ? "Đang lưu..." : `Lưu cho ${chosen.length} cụ`}</button></div>
      </div>
    );
  };

  if (loading) return <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">Đang tải hoạt động hôm nay...</p>;
  if (activities.length === 0) return <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">{error || "Không có việc cần ghi: bạn chưa được phân công cụ nào hôm nay, hoặc hôm nay không có lịch hoạt động. Cụ ngoài nhóm chỉ xem được ở Nhật ký chăm sóc."}</p>;

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">Bấm vào ảnh đại diện của cụ để ghi. Vàng: chờ ghi · Xanh: đã ghi · Viền đứt: chưa ghi được.</p>
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</p>}
      {activities.map((activity) => {
        const key = keyOf(activity);
        const done = activity.elderly.filter((p) => p.status === "Done").length;
        const waiting = activity.elderly.filter(canRecord).length;
        const active = opened?.key === key;
        const current = active && opened && "elderlyId" in opened ? activity.elderly.find((p) => p.elderlyId === opened.elderlyId) : undefined;
        const shortNames = activity.elderly.map((p) => words(p.fullName).at(-1));
        return (
          <section key={key} className={`rounded-xl border bg-white px-4 py-3 ${active ? "border-teal-400 ring-1 ring-teal-200" : "border-slate-200"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="mr-auto text-sm font-semibold text-slate-800">{activity.startTime} {activity.activityName}<span className="ml-2 text-xs font-normal text-slate-500">{typeLabels[activity.careType] ?? activity.careType}</span></h3>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${done === activity.elderly.length ? "bg-emerald-50 text-emerald-700" : done ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{done}/{activity.elderly.length} đã ghi</span>
              {activity.careType !== "VITALS" && waiting > 1 && <button type="button" disabled={saving} onClick={() => { reset(); setOpened(active && opened && "group" in opened ? null : { key, group: true, excluded: [] }); }} className={btn}>Ghi chung {waiting} cụ</button>}
            </div>
            <div className="mt-2 flex flex-wrap gap-3">
              {activity.elderly.map((person) => {
                const short = words(person.fullName).at(-1)!;
                const label = shortNames.filter((n) => n === short).length > 1 ? words(person.fullName).slice(-2).join(" ") : short;
                const chosen = current?.elderlyId === person.elderlyId;
                return (
                  <button key={person.elderlyId} type="button" disabled={saving} onClick={() => pick(activity, person)} title={`${person.fullName} · ${statusText(person)}`} aria-label={`${person.fullName}, ${statusText(person)}`} aria-pressed={chosen} className="w-14 text-center">
                    <span className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full text-xs font-semibold ${avatarClass(person)} ${chosen ? "ring-2 ring-sky-500 ring-offset-1" : ""}`}>{person.status === "Done" ? "✓" : person.status === "Skipped" ? "–" : initials(person.fullName)}</span>
                    <span className={`mt-1 block truncate text-xs ${chosen ? "font-semibold text-slate-900" : "text-slate-600"}`}>{label}</span>
                  </button>
                );
              })}
            </div>
            {current && personPanel(activity, current)}
            {active && opened && "group" in opened && groupPanel(activity, opened.excluded)}
          </section>
        );
      })}
    </div>
  );
}
