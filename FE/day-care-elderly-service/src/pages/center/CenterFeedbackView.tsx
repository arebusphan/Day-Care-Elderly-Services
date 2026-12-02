import React, { useCallback, useEffect, useState } from "react";
import feedbackService, { FEEDBACK_CRITERIA, SATISFACTION_LABELS } from "../../services/feedbackService";
import type { Feedback, FeedbackSummary } from "../../services/feedbackService";
import StarRating from "../../components/StarRating";
import { apiErrorMessage } from "../../lib/apiError";

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const fmt = (v: number | null) => (v == null ? "—" : v.toFixed(1));

/** Quản lý xem gia đình đánh giá dịch vụ và nhân viên theo tháng */
const CenterFeedbackView: React.FC = () => {
  const [month, setMonth] = useState(thisMonth());
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [list, setList] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (m: string) => {
    setLoading(true);
    setError("");
    try {
      const [s, l] = await Promise.all([feedbackService.summary(m), feedbackService.list(m)]);
      setSummary(s.data ?? null);
      setList(l.data ?? []);
    } catch (err) {
      setError(apiErrorMessage(err, "Không tải được đánh giá."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(month); }, [month, load]);

  const maxDist = Math.max(1, ...(summary?.overallDistribution ?? [0]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Đánh giá từ gia đình</h2>
          <p className="mt-1 text-sm text-slate-500">Mức độ hài lòng về dịch vụ và nhân viên, theo tháng. Phiếu ≤ 2 sao được báo cho quản lý ngay.</p>
        </div>
        <label className="text-sm text-slate-600">
          Tháng{" "}
          <input type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="ml-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
        </label>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      {loading || !summary ? (
        <p className="text-sm text-slate-500">Đang tải…</p>
      ) : summary.feedbackCount === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Chưa có phiếu đánh giá nào trong tháng này.</p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase text-slate-500">Hài lòng chung</p>
              <div className="mt-2 flex items-end gap-3">
                <span className="text-4xl font-bold text-slate-900">{fmt(summary.averageOverall)}</span>
                <div className="pb-1">
                  <StarRating value={Math.round(summary.averageOverall ?? 0)} readOnly />
                  <p className="text-xs text-slate-500">{summary.feedbackCount} phiếu · {summary.lowRatingCount} phiếu ≤ 2 sao</p>
                </div>
              </div>
              <div className="mt-4 space-y-1.5">
                {[5, 4, 3, 2, 1].map((n) => {
                  const c = summary.overallDistribution[n - 1] ?? 0;
                  return (
                    <div key={n} className="flex items-center gap-2 text-xs">
                      <span className="w-10 text-slate-600">{n} sao</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full ${n <= 2 ? "bg-rose-400" : "bg-amber-400"}`} style={{ width: `${(c / maxDist) * 100}%` }} />
                      </div>
                      <span className="w-6 text-right text-slate-600">{c}</span>
                    </div>
                  );
                })}
              </div>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase text-slate-500">Theo tiêu chí</p>
              <ul className="mt-3 space-y-2.5">
                {([
                  ["Chăm sóc", summary.averageCare],
                  ["Ăn uống", summary.averageMeal],
                  ["Thái độ phục vụ", summary.averageAttitude],
                  ["Vệ sinh", summary.averageHygiene],
                ] as const).map(([label, v]) => (
                  <li key={label} className="flex items-center justify-between text-sm">
                    <span className="text-slate-700">{label}</span>
                    <span className="flex items-center gap-2"><StarRating value={Math.round(v ?? 0)} readOnly size="sm" /><b className="w-8 text-right">{fmt(v)}</b></span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b px-4 py-3"><h3 className="font-semibold">Đánh giá theo nhân viên</h3></div>
            {summary.staff.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">Chưa có gia đình nào chấm sao nhân viên trong tháng này.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr><th className="px-4 py-2">Nhân viên</th><th className="px-4 py-2">Chức vụ</th><th className="px-4 py-2">Điểm TB</th><th className="px-4 py-2">Lượt chấm</th></tr>
                </thead>
                <tbody className="divide-y">
                  {summary.staff.map((s) => (
                    <tr key={s.staffId}>
                      <td className="px-4 py-2 font-medium">{s.staffName}</td>
                      <td className="px-4 py-2 text-slate-600">{s.position ?? "—"}</td>
                      <td className="px-4 py-2"><span className="flex items-center gap-2"><StarRating value={Math.round(s.averageStars)} readOnly size="sm" />{s.averageStars.toFixed(1)}</span></td>
                      <td className="px-4 py-2">{s.ratingCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b px-4 py-3"><h3 className="font-semibold">Phiếu đánh giá ({list.length})</h3><p className="text-xs text-slate-500">Phiếu điểm thấp xếp trước.</p></div>
            <ul className="divide-y">
              {list.map((f) => (
                <li key={f.feedbackId} className={`p-4 ${f.overallRating <= 2 ? "bg-rose-50/50" : ""}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm"><b>{f.elderlyName}</b> <span className="text-slate-500">· gia đình {f.familyName}</span></p>
                    <span className="flex items-center gap-2 text-sm"><StarRating value={f.overallRating} readOnly size="sm" /><span className="text-slate-600">{SATISFACTION_LABELS[f.overallRating]}</span></span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {FEEDBACK_CRITERIA.map((c) => `${c.label} ${f[c.key]}★`).join(" · ")}
                  </p>
                  {f.comment && <p className="mt-2 whitespace-pre-line text-sm text-slate-800">“{f.comment}”</p>}
                  {f.staffRatings.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-slate-600">
                      {f.staffRatings.map((r) => (
                        <li key={r.staffId}>👤 {r.staffName}: {r.stars}★{r.comment ? ` — ${r.comment}` : ""}</li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-1 text-[11px] text-slate-400">{new Date(f.updatedAt ?? f.createdAt).toLocaleString("vi-VN")}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
};

export default CenterFeedbackView;
