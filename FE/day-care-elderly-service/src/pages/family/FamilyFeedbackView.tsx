import React, { useCallback, useEffect, useState } from "react";
import elderlyService from "../../services/elderlyService";
import type { ElderlyProfileDto } from "../../types/elderly";
import feedbackService, { FEEDBACK_CRITERIA, SATISFACTION_LABELS } from "../../services/feedbackService";
import type { FamilyFeedbackPage } from "../../services/feedbackService";
import StarRating from "../../components/StarRating";
import { apiErrorMessage } from "../../lib/apiError";

type Criteria = (typeof FEEDBACK_CRITERIA)[number]["key"];
interface FormState {
  overallRating: number;
  careRating: number;
  mealRating: number;
  attitudeRating: number;
  hygieneRating: number;
  comment: string;
  staff: Record<number, { stars: number; comment: string }>;
}

const emptyForm = (): FormState => ({
  overallRating: 0, careRating: 0, mealRating: 0, attitudeRating: 0, hygieneRating: 0, comment: "", staff: {},
});

const monthLabel = (m: string) => {
  const [y, mo] = m.split("-");
  return `${mo}/${y}`;
};

/** Gia đình đánh giá mức độ hài lòng về dịch vụ và nhân viên chăm cụ (mỗi tháng 1 phiếu, sửa được trong tháng) */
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
    setNotice("");
    try {
      const res = await feedbackService.getMine(id);
      const data = res.data;
      if (!data) throw new Error(res.message);
      setPage(data);
      const fb = data.feedback;
      setForm(fb
        ? {
            overallRating: fb.overallRating, careRating: fb.careRating, mealRating: fb.mealRating,
            attitudeRating: fb.attitudeRating, hygieneRating: fb.hygieneRating, comment: fb.comment ?? "",
            staff: Object.fromEntries(fb.staffRatings.map((s) => [s.staffId, { stars: s.stars, comment: s.comment ?? "" }])),
          }
        : emptyForm());
    } catch (err) {
      setError(apiErrorMessage(err, "Không tải được phiếu đánh giá."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (elderlyId) void load(elderlyId); }, [elderlyId, load]);

  const setCriteria = (k: Criteria | "overallRating", v: number) => setForm((f) => ({ ...f, [k]: v }));
  const setStaff = (staffId: number, patch: Partial<{ stars: number; comment: string }>) =>
    setForm((f) => ({ ...f, staff: { ...f.staff, [staffId]: { ...(f.staff[staffId] ?? { stars: 0, comment: "" }), ...patch } } }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elderlyId) return;
    setError("");
    setNotice("");
    // Cùng quy tắc với BE: bắt buộc chấm đủ 1–5 sao cho mức hài lòng chung và 4 tiêu chí
    const missing = [
      ...(form.overallRating ? [] : ["mức độ hài lòng chung"]),
      ...FEEDBACK_CRITERIA.filter((c) => !form[c.key]).map((c) => c.label.toLowerCase()),
    ];
    if (missing.length) return setError(`Vui lòng chấm sao cho: ${missing.join(", ")}.`);
    if (form.comment.length > 1000) return setError("Nhận xét tối đa 1000 ký tự.");

    setSaving(true);
    try {
      const res = await feedbackService.save({
        elderlyId,
        overallRating: form.overallRating,
        careRating: form.careRating,
        mealRating: form.mealRating,
        attitudeRating: form.attitudeRating,
        hygieneRating: form.hygieneRating,
        comment: form.comment.trim() || undefined,
        staffRatings: Object.entries(form.staff)
          .filter(([, s]) => s.stars > 0)
          .map(([id, s]) => ({ staffId: Number(id), stars: s.stars, comment: s.comment.trim() || undefined })),
      });
      setNotice(res.message || "Đã gửi đánh giá.");
      await load(elderlyId);
      setNotice(res.message || "Đã gửi đánh giá.");
    } catch (err) {
      setError(apiErrorMessage(err, "Không gửi được đánh giá."));
    } finally {
      setSaving(false);
    }
  };

  const editable = !!page?.editable;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Đánh giá dịch vụ</h2>
          <p className="mt-1 text-sm text-slate-500">
            Ý kiến của gia đình giúp trung tâm chăm sóc người thân tốt hơn. Mỗi tháng một phiếu, sửa được trong tháng.
          </p>
        </div>
        {profiles.length > 1 && (
          <select
            aria-label="Chọn người thân"
            value={elderlyId ?? ""}
            onChange={(e) => setElderlyId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {profiles.map((p) => <option key={p.elderlyId} value={p.elderlyId}>{p.fullName}</option>)}
          </select>
        )}
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}

      {loading ? (
        <p className="text-sm text-slate-500">Đang tải…</p>
      ) : profiles.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Bạn chưa có hồ sơ người thân để đánh giá.
        </p>
      ) : page && (
        <form onSubmit={submit} className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-slate-800">Tháng {monthLabel(page.month)}</h3>
              {page.feedback && (
                <span className="text-xs text-slate-500">
                  Đã gửi{page.feedback.updatedAt ? " · đã sửa" : ""} lúc{" "}
                  {new Date(page.feedback.updatedAt ?? page.feedback.createdAt).toLocaleString("vi-VN")}
                </span>
              )}
            </div>

            <div className="mt-4 rounded-lg bg-amber-50/60 p-4 text-center">
              <p className="text-sm font-medium text-slate-700">Mức độ hài lòng chung *</p>
              <div className="mt-1">
                <StarRating value={form.overallRating} onChange={editable ? (v) => setCriteria("overallRating", v) : undefined} readOnly={!editable} size="lg" label="Mức độ hài lòng chung" />
              </div>
              <p className="mt-1 h-5 text-sm font-semibold text-amber-700">{SATISFACTION_LABELS[form.overallRating]}</p>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {FEEDBACK_CRITERIA.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                  <span className="text-sm text-slate-700">{c.label} *</span>
                  <StarRating value={form[c.key]} onChange={editable ? (v) => setCriteria(c.key, v) : undefined} readOnly={!editable} label={c.label} />
                </div>
              ))}
            </div>

            <label className="mt-4 block text-sm font-medium text-slate-700">
              Nhận xét / góp ý (không bắt buộc)
              <textarea
                rows={3}
                maxLength={1000}
                disabled={!editable}
                value={form.comment}
                onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))}
                placeholder="Điều gia đình hài lòng, hoặc điều trung tâm cần cải thiện…"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal disabled:bg-slate-50"
              />
            </label>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-800">Đánh giá nhân viên chăm sóc</h3>
            <p className="mt-1 text-xs text-slate-500">Nhân viên đã chăm người thân của bạn trong 30 ngày qua. Không bắt buộc, chấm người bạn muốn.</p>
            {page.staffCandidates.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">Chưa có nhân viên nào được phân chăm người thân trong 30 ngày qua.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {page.staffCandidates.map((s) => {
                  const r = form.staff[s.staffId] ?? { stars: 0, comment: "" };
                  return (
                    <li key={s.staffId} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                      <div>
                        <p className="text-sm font-medium text-slate-800">{s.fullName}</p>
                        {s.position && <p className="text-xs text-slate-500">{s.position}</p>}
                      </div>
                      <StarRating value={r.stars} onChange={editable ? (v) => setStaff(s.staffId, { stars: v }) : undefined} readOnly={!editable} label={`Đánh giá ${s.fullName}`} />
                      {r.stars > 0 && (
                        <input
                          type="text"
                          maxLength={500}
                          disabled={!editable}
                          value={r.comment}
                          onChange={(e) => setStaff(s.staffId, { comment: e.target.value })}
                          placeholder={`Nhận xét về ${s.fullName} (không bắt buộc)`}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:col-span-2 disabled:bg-slate-50"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {editable && (
            <button type="submit" disabled={saving} className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
              {saving ? "Đang gửi…" : page.feedback ? "Cập nhật đánh giá" : "Gửi đánh giá"}
            </button>
          )}
        </form>
      )}
    </div>
  );
};

export default FamilyFeedbackView;
