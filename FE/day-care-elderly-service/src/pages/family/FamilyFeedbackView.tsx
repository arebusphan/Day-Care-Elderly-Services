import React, { useCallback, useEffect, useMemo, useState } from "react";
import elderlyService from "../../services/elderlyService";
import type { ElderlyProfileDto } from "../../types/elderly";
import feedbackService, { RECOMMEND_OPTIONS, SATISFACTION_LABELS, scoreLabel } from "../../services/feedbackService";
import type { FamilyFeedbackPage, Recommend } from "../../services/feedbackService";
import StarRating from "../../components/StarRating";
import { apiErrorMessage } from "../../lib/apiError";

interface StaffInput { stars: number; comment: string; tags: string[] }
interface FormState {
  /** Mã câu → 1..5, 0 = không áp dụng; chưa có khóa = chưa trả lời */
  answers: Record<string, number>;
  overallScore: number | null;
  expectationPercent: number | null;
  recommend: Recommend | null;
  bestThing: string;
  improveThing: string;
  staff: Record<number, StaffInput>;
}

const emptyForm = (): FormState => ({
  answers: {}, overallScore: null, expectationPercent: null, recommend: null, bestThing: "", improveThing: "", staff: {},
});

const monthLabel = (m: string) => {
  const [y, mo] = m.split("-");
  return `${mo}/${y}`;
};

const scoreColor = (s: number, on: boolean) =>
  !on ? "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
    : s <= 6 ? "border-rose-500 bg-rose-500 text-white"
    : s <= 8 ? "border-amber-500 bg-amber-500 text-white"
    : "border-emerald-600 bg-emerald-600 text-white";

const Card: React.FC<{ letter: string; title: string; hint?: string | null; children: React.ReactNode; right?: React.ReactNode }> = ({ letter, title, hint, children, right }) => (
  <section className="rounded-xl border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex items-start gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-teal-600 text-sm font-bold text-white">{letter}</span>
        <div>
          <h3 className="font-semibold text-slate-800">{title}</h3>
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
        </div>
      </div>
      {right}
    </div>
    <div className="mt-4">{children}</div>
  </section>
);

/**
 * Phiếu đánh giá dịch vụ theo tháng (mỗi tháng 1 phiếu, sửa được trong tháng).
 * Tham khảo mẫu khảo sát hài lòng của Bộ Y tế (QĐ 3869) và CAHPS Nursing Home Family Survey.
 */
const FamilyFeedbackView: React.FC = () => {
  const [profiles, setProfiles] = useState<ElderlyProfileDto[]>([]);
  const [elderlyId, setElderlyId] = useState<number | null>(null);
  const [page, setPage] = useState<FamilyFeedbackPage | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    elderlyService.getMyElderlyProfiles()
      .then((res) => {
        const list = res.data ?? [];
        setProfiles(list);
        setElderlyId(list[0]?.elderlyId ?? null);
        if (list.length === 0) setLoading(false);
      })
      .catch((err) => { setError(apiErrorMessage(err, "Không tải được hồ sơ người thân.")); setLoading(false); });
  }, []);

  const load = useCallback(async (id: number) => {
    setLoading(true);
    setError("");
    try {
      const res = await feedbackService.getMine(id);
      const data = res.data;
      if (!data) throw new Error(res.message);
      setPage(data);
      const fb = data.feedback;
      // Phiếu kiểu cũ: không nạp lại câu trả lời quy đổi, gia đình chấm lại theo phiếu mới
      setForm(fb && !fb.isLegacy
        ? {
            answers: { ...fb.answers },
            overallScore: fb.overallScore,
            expectationPercent: fb.expectationPercent,
            recommend: fb.recommend,
            bestThing: fb.bestThing ?? "",
            improveThing: fb.improveThing ?? "",
            staff: Object.fromEntries(fb.staffRatings.map((s) => [s.staffId, { stars: s.stars, comment: s.comment ?? "", tags: s.tags }])),
          }
        : emptyForm());
    } catch (err) {
      setError(apiErrorMessage(err, "Không tải được phiếu đánh giá."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (elderlyId) void load(elderlyId); }, [elderlyId, load]);

  const editable = !!page?.editable;
  const sections = useMemo(() => page?.sections ?? [], [page]);
  const allKeys = useMemo(() => sections.flatMap((s) => s.questions.map((q) => q.key)), [sections]);
  const answered = allKeys.filter((k) => form.answers[k] !== undefined).length
    + (form.overallScore != null ? 1 : 0) + (form.expectationPercent != null ? 1 : 0) + (form.recommend ? 1 : 0);
  const total = allKeys.length + 3;

  const setAnswer = (key: string, v: number) => setForm((f) => ({ ...f, answers: { ...f.answers, [key]: v } }));
  const setStaff = (staffId: number, patch: Partial<StaffInput>) =>
    setForm((f) => ({ ...f, staff: { ...f.staff, [staffId]: { ...(f.staff[staffId] ?? { stars: 0, comment: "", tags: [] }), ...patch } } }));
  const toggleTag = (staffId: number, tag: string) => {
    const cur = form.staff[staffId]?.tags ?? [];
    setStaff(staffId, { tags: cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag] });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elderlyId || !page) return;
    setError("");
    setNotice("");
    // Cùng quy tắc với BE: đủ mọi câu (sao hoặc Không áp dụng) + điểm chung + % mong đợi + giới thiệu
    const missingQ = sections.flatMap((s) => s.questions.filter((q) => form.answers[q.key] === undefined).map((q) => `${s.key}. ${q.text}`));
    const missing = [
      ...missingQ,
      ...(form.overallScore == null ? ["G. Điểm chung 0–10"] : []),
      ...(form.expectationPercent == null ? ["G. Mức đáp ứng mong đợi"] : []),
      ...(form.recommend ? [] : ["G. Có giới thiệu trung tâm không"]),
    ];
    if (missing.length) {
      setError(`Còn ${missing.length} mục chưa trả lời: ${missing.slice(0, 3).join("; ")}${missing.length > 3 ? "…" : ""}`);
      return;
    }
    setSaving(true);
    try {
      const res = await feedbackService.save({
        elderlyId,
        answers: Object.fromEntries(allKeys.map((k) => [k, form.answers[k]])),
        overallScore: form.overallScore!,
        expectationPercent: form.expectationPercent!,
        recommend: form.recommend!,
        bestThing: form.bestThing.trim() || undefined,
        improveThing: form.improveThing.trim() || undefined,
        staffRatings: Object.entries(form.staff)
          .filter(([, s]) => s.stars > 0)
          .map(([id, s]) => ({ staffId: Number(id), stars: s.stars, comment: s.comment.trim() || undefined, tags: s.tags })),
      });
      await load(elderlyId);
      setNotice(res.message || "Đã gửi đánh giá.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(apiErrorMessage(err, "Không gửi được đánh giá."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Phiếu đánh giá dịch vụ</h2>
          <p className="mt-1 text-sm text-slate-500">
            Ý kiến của gia đình giúp trung tâm chăm sóc người thân tốt hơn. Mỗi tháng một phiếu, sửa được trong tháng.
          </p>
        </div>
        {profiles.length > 1 && (
          <select aria-label="Chọn người thân" value={elderlyId ?? ""} onChange={(e) => setElderlyId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            {profiles.map((p) => <option key={p.elderlyId} value={p.elderlyId}>{p.fullName}</option>)}
          </select>
        )}
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}

      {loading ? (
        <p className="text-sm text-slate-500">Đang tải…</p>
      ) : profiles.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Bạn chưa có hồ sơ người thân để đánh giá.</p>
      ) : page && (
        <form onSubmit={submit} className="space-y-4">
          {/* Thông tin chung */}
          <section className="rounded-xl border border-teal-200 bg-teal-50/60 p-4">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-slate-500">Người cao tuổi</dt><dd className="font-semibold text-slate-800">{page.elderlyName}</dd></div>
              <div><dt className="text-xs text-slate-500">Tháng đánh giá</dt><dd className="font-semibold text-slate-800">{monthLabel(page.month)}</dd></div>
              <div><dt className="text-xs text-slate-500">Quan hệ với cụ</dt><dd className="font-semibold text-slate-800">{page.relation || "—"}</dd></div>
              <div><dt className="text-xs text-slate-500">Số ngày cụ đến trung tâm</dt><dd className="font-semibold text-slate-800">{page.daysAttended} ngày</dd></div>
            </dl>
            {page.feedback && (
              <p className="mt-3 text-xs text-slate-600">
                {page.feedback.isLegacy ? "Gia đình đã gửi phiếu kiểu cũ tháng này, vui lòng chấm lại theo phiếu mới. " : ""}
                Đã gửi{page.feedback.updatedAt ? " · đã sửa" : ""} lúc {new Date(page.feedback.updatedAt ?? page.feedback.createdAt).toLocaleString("vi-VN")}
              </p>
            )}
            {editable && (
              <div className="mt-3">
                <div className="flex justify-between text-xs text-slate-600"><span>Đã trả lời</span><span>{answered}/{total}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white">
                  <div className="h-full bg-teal-600 transition-all" style={{ width: `${(answered / total) * 100}%` }} />
                </div>
              </div>
            )}
          </section>

          <p className="text-xs text-slate-500">
            Thang điểm: 1 Rất không hài lòng · 2 Không hài lòng · 3 Bình thường · 4 Hài lòng · 5 Rất hài lòng.
            Chọn <b>Không áp dụng</b> nếu mục đó không liên quan tới cụ. Mục có dấu * là bắt buộc.
          </p>

          {/* A–F: câu hỏi 1–5 */}
          {sections.map((s) => (
            <Card key={s.key} letter={s.key} title={s.title} hint={s.hint}>
              <ul className="divide-y divide-slate-100">
                {s.questions.map((q, i) => {
                  const v = form.answers[q.key];
                  return (
                    <li key={q.key} className="flex flex-col gap-2 py-3 xl:flex-row xl:items-center xl:justify-between">
                      <p className="min-w-0 flex-1 text-sm text-slate-700">
                        <span className="mr-1 text-slate-400">{s.key}{i + 1}.</span>{q.text} <span className="text-rose-500">*</span>
                      </p>
                      <div className="flex shrink-0 flex-wrap items-center gap-3">
                        <StarRating value={v && v > 0 ? v : 0} onChange={editable ? (n) => setAnswer(q.key, n) : undefined} readOnly={!editable} label={q.text} />
                        <button type="button" disabled={!editable} onClick={() => setAnswer(q.key, 0)} aria-pressed={v === 0}
                          className={`rounded-full border px-2.5 py-0.5 text-xs ${v === 0 ? "border-slate-600 bg-slate-600 text-white" : "border-slate-300 text-slate-500 hover:border-slate-500"}`}>
                          Không áp dụng
                        </button>
                        <span className={`min-w-24 text-xs ${v === undefined ? "text-slate-300" : v <= 2 && v > 0 ? "font-medium text-rose-600" : "text-slate-500"}`}>
                          {v === undefined ? "Chưa chọn" : SATISFACTION_LABELS[v]}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}

          {/* G: đánh giá tổng thể */}
          <Card letter="G" title="Đánh giá tổng thể">
            <div className="space-y-5">
              <div>
                <p className="text-sm font-medium text-slate-700">Gia đình chấm trung tâm bao nhiêu điểm? <span className="text-rose-500">*</span></p>
                <p className="text-xs text-slate-500">0 = tệ nhất có thể, 10 = tốt nhất có thể</p>
                <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Điểm chung 0 đến 10">
                  {Array.from({ length: 11 }, (_, n) => (
                    <button key={n} type="button" role="radio" aria-checked={form.overallScore === n} disabled={!editable}
                      onClick={() => setForm((f) => ({ ...f, overallScore: n }))}
                      className={`size-9 rounded-lg border text-sm font-semibold transition ${scoreColor(n, form.overallScore === n)}`}>
                      {n}
                    </button>
                  ))}
                </div>
                <p className="mt-1 h-5 text-sm font-semibold text-slate-700">{form.overallScore != null ? scoreLabel(form.overallScore) : ""}</p>
              </div>

              <div>
                <p className="text-sm font-medium text-slate-700">Dịch vụ đáp ứng được bao nhiêu % mong đợi của gia đình? <span className="text-rose-500">*</span></p>
                <div className="mt-2 flex items-center gap-3">
                  <input type="range" min={0} max={100} step={10} disabled={!editable} aria-label="Phần trăm đáp ứng mong đợi"
                    value={form.expectationPercent ?? 50}
                    onChange={(e) => setForm((f) => ({ ...f, expectationPercent: Number(e.target.value) }))}
                    className={`flex-1 accent-teal-600 ${form.expectationPercent == null ? "opacity-40" : ""}`} />
                  <span className="w-14 text-right text-lg font-bold text-teal-700">{form.expectationPercent != null ? `${form.expectationPercent}%` : "—"}</span>
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-slate-700">Gia đình có giới thiệu trung tâm cho người quen không? <span className="text-rose-500">*</span></p>
                <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Giới thiệu trung tâm">
                  {RECOMMEND_OPTIONS.map((o) => (
                    <button key={o.value} type="button" role="radio" aria-checked={form.recommend === o.value} disabled={!editable}
                      onClick={() => setForm((f) => ({ ...f, recommend: o.value }))}
                      className={`rounded-full border px-4 py-1.5 text-sm ${form.recommend === o.value ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300 text-slate-700 hover:border-teal-500"}`}>
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* H: nhân viên */}
          <Card letter="H" title="Đánh giá nhân viên chăm sóc" hint="Nhân viên đã chăm người thân trong 30 ngày qua. Không bắt buộc, chấm người bạn muốn.">
            {page.staffCandidates.length === 0 ? (
              <p className="text-sm text-slate-500">Chưa có nhân viên nào được phân chăm người thân trong 30 ngày qua.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {page.staffCandidates.map((s) => {
                  const r = form.staff[s.staffId] ?? { stars: 0, comment: "", tags: [] };
                  return (
                    <li key={s.staffId} className="space-y-2 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-slate-800">{s.fullName}</p>
                          {s.position && <p className="text-xs text-slate-500">{s.position}</p>}
                        </div>
                        <StarRating value={r.stars} onChange={editable ? (v) => setStaff(s.staffId, { stars: v }) : undefined} readOnly={!editable} label={`Đánh giá ${s.fullName}`} />
                      </div>
                      {r.stars > 0 && (
                        <>
                          <div className="flex flex-wrap gap-1.5">
                            {(page.staffTags ?? []).map((t) => {
                              const on = r.tags.includes(t);
                              return (
                                <button key={t} type="button" disabled={!editable} aria-pressed={on} onClick={() => toggleTag(s.staffId, t)}
                                  className={`rounded-full border px-2.5 py-0.5 text-xs ${on ? "border-amber-500 bg-amber-50 text-amber-800" : "border-slate-200 text-slate-500 hover:border-amber-400"}`}>
                                  {on ? "✓ " : ""}{t}
                                </button>
                              );
                            })}
                          </div>
                          <input type="text" maxLength={500} disabled={!editable} value={r.comment}
                            onChange={(e) => setStaff(s.staffId, { comment: e.target.value })}
                            placeholder={`Nhận xét về ${s.fullName} (không bắt buộc)`}
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50" />
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* I: ý kiến */}
          <Card letter="I" title="Ý kiến của gia đình" hint="Không bắt buộc">
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["bestThing", "Điều gia đình hài lòng nhất", "Ví dụ: nhân viên rất kiên nhẫn với cụ…"],
                ["improveThing", "Điều trung tâm cần cải thiện", "Ví dụ: bữa trưa hơi mặn…"],
              ] as const).map(([k, label, ph]) => (
                <label key={k} className="block text-sm font-medium text-slate-700">
                  {label}
                  <textarea rows={3} maxLength={1000} disabled={!editable} value={form[k]} placeholder={ph}
                    onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal disabled:bg-slate-50" />
                </label>
              ))}
            </div>
          </Card>

          {editable ? (
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={saving} className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
                {saving ? "Đang gửi…" : page.feedback && !page.feedback.isLegacy ? "Cập nhật đánh giá" : "Gửi đánh giá"}
              </button>
              <span className="text-xs text-slate-500">Đã trả lời {answered}/{total} mục bắt buộc</span>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Phiếu tháng cũ chỉ xem, không sửa được.</p>
          )}
        </form>
      )}
    </div>
  );
};

export default FamilyFeedbackView;
