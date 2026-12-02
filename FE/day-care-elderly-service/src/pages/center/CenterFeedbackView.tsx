import React, { useCallback, useEffect, useMemo, useState } from "react";
import feedbackService, { RECOMMEND_OPTIONS, SATISFACTION_LABELS } from "../../services/feedbackService";
import type { Feedback, FeedbackSection, FeedbackSummary } from "../../services/feedbackService";
import StarRating from "../../components/StarRating";
import { apiErrorMessage } from "../../lib/apiError";

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const fmt = (v: number | null, digits = 1) => (v == null ? "—" : v.toFixed(digits));
const barColor = (v: number | null) => (v == null ? "bg-slate-200" : v < 3 ? "bg-rose-400" : v < 4 ? "bg-amber-400" : "bg-emerald-500");

const Stat: React.FC<{ label: string; value: string; sub?: string; tone?: string }> = ({ label, value, sub, tone = "text-slate-900" }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4">
    <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
    <p className={`mt-1 text-3xl font-bold ${tone}`}>{value}</p>
    {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
  </div>
);

/** Quản lý xem gia đình đánh giá dịch vụ và nhân viên theo tháng (phiếu v2: 6 nhóm A–F + điểm chung 0–10) */
const CenterFeedbackView: React.FC = () => {
  const [month, setMonth] = useState(thisMonth());
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [list, setList] = useState<Feedback[]>([]);
  const [sections, setSections] = useState<FeedbackSection[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    feedbackService.questions().then((r) => setSections(r.data ?? [])).catch(() => undefined);
  }, []);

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

  const questionText = useMemo(
    () => Object.fromEntries(sections.flatMap((s) => s.questions.map((q, i) => [q.key, `${s.key}${i + 1}. ${q.text}`]))),
    [sections],
  );
  const recommendLabel = (v: string | null) => RECOMMEND_OPTIONS.find((o) => o.value === v)?.label ?? "—";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Đánh giá từ gia đình</h2>
          <p className="mt-1 text-sm text-slate-500">
            Tổng hợp phiếu đánh giá theo tháng. Phiếu điểm chung ≤ 6 hoặc có câu 1–2 sao được báo cho quản lý ngay.
          </p>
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
          {/* Chỉ số chính */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Điểm chung" value={`${fmt(summary.averageScore)}/10`} sub={`${summary.feedbackCount} phiếu`}
              tone={summary.averageScore != null && summary.averageScore <= 6 ? "text-rose-600" : "text-slate-900"} />
            <Stat label="Đáp ứng mong đợi" value={summary.averageExpectation != null ? `${Math.round(summary.averageExpectation)}%` : "—"} sub="Trung bình các phiếu" />
            <Stat label="Sẵn sàng giới thiệu" value={summary.recommendPercent != null ? `${Math.round(summary.recommendPercent)}%` : "—"}
              sub={`Có ${summary.recommendYes} · Có thể ${summary.recommendMaybe} · Không ${summary.recommendNo}`} />
            <Stat label="Cần liên hệ lại" value={String(summary.lowCount)} sub="Phiếu chưa hài lòng"
              tone={summary.lowCount > 0 ? "text-rose-600" : "text-emerald-600"} />
          </div>

          {/* Phân bố điểm chung */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Phân bố điểm chung</p>
            <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-slate-100">
              {([[0, "bg-rose-400"], [1, "bg-amber-400"], [2, "bg-emerald-500"]] as const).map(([i, c]) => (
                <div key={i} className={c} style={{ width: `${(summary.scoreGroups[i] / summary.feedbackCount) * 100}%` }} />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
              <span><i className="mr-1 inline-block size-2 rounded-full bg-rose-400" />0–6 chưa hài lòng: {summary.scoreGroups[0]}</span>
              <span><i className="mr-1 inline-block size-2 rounded-full bg-amber-400" />7–8 hài lòng: {summary.scoreGroups[1]}</span>
              <span><i className="mr-1 inline-block size-2 rounded-full bg-emerald-500" />9–10 rất hài lòng: {summary.scoreGroups[2]}</span>
            </div>
          </section>

          {/* Theo nhóm A–F, bấm để xem từng câu */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b px-4 py-3">
              <h3 className="font-semibold">Theo nhóm câu hỏi</h3>
              <p className="text-xs text-slate-500">Điểm trung bình 1–5 (bỏ qua "Không áp dụng"). Bấm vào nhóm để xem từng câu.</p>
            </div>
            <ul className="divide-y">
              {summary.sections.map((s) => (
                <li key={s.key}>
                  <button type="button" onClick={() => setOpen(open === s.key ? null : s.key)} aria-expanded={open === s.key}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                    <span className="grid size-6 place-items-center rounded bg-teal-600 text-xs font-bold text-white">{s.key}</span>
                    <span className="flex-1 text-sm font-medium text-slate-800">{s.title}</span>
                    <span className="hidden h-2 w-40 overflow-hidden rounded-full bg-slate-100 sm:block">
                      <span className={`block h-full ${barColor(s.average)}`} style={{ width: `${((s.average ?? 0) / 5) * 100}%` }} />
                    </span>
                    <b className="w-10 text-right text-sm">{fmt(s.average)}</b>
                    <span className="text-slate-400">{open === s.key ? "▾" : "▸"}</span>
                  </button>
                  {open === s.key && (
                    <ul className="space-y-2 bg-slate-50/60 px-4 pb-3 pl-[3.25rem]">
                      {s.questions.map((q) => (
                        <li key={q.key} className="flex items-center gap-3 text-sm">
                          <span className="flex-1 text-slate-700">{q.text}</span>
                          <StarRating value={Math.round(q.average ?? 0)} readOnly size="sm" />
                          <b className="w-8 text-right">{fmt(q.average)}</b>
                          <span className="w-14 text-right text-xs text-slate-500">{q.count} phiếu</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {/* Nhân viên */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b px-4 py-3"><h3 className="font-semibold">Đánh giá theo nhân viên</h3></div>
            {summary.staff.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">Chưa có gia đình nào chấm sao nhân viên trong tháng này.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr><th className="px-4 py-2">Nhân viên</th><th className="px-4 py-2">Chức vụ</th><th className="px-4 py-2">Điểm TB</th><th className="px-4 py-2">Lượt</th><th className="px-4 py-2">Được khen</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {summary.staff.map((s) => (
                      <tr key={s.staffId}>
                        <td className="px-4 py-2 font-medium">{s.staffName}</td>
                        <td className="px-4 py-2 text-slate-600">{s.position ?? "—"}</td>
                        <td className="px-4 py-2"><span className="flex items-center gap-2"><StarRating value={Math.round(s.averageStars)} readOnly size="sm" />{s.averageStars.toFixed(1)}</span></td>
                        <td className="px-4 py-2">{s.ratingCount}</td>
                        <td className="px-4 py-2">
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(s.tagCounts).sort((a, b) => b[1] - a[1]).map(([t, c]) => (
                              <span key={t} className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800">{t} ×{c}</span>
                            ))}
                            {Object.keys(s.tagCounts).length === 0 && <span className="text-xs text-slate-400">—</span>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Từng phiếu */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b px-4 py-3">
              <h3 className="font-semibold">Phiếu đánh giá ({list.length})</h3>
              <p className="text-xs text-slate-500">Phiếu chưa hài lòng xếp trước. Bấm vào phiếu để xem chi tiết từng câu.</p>
            </div>
            <ul className="divide-y">
              {list.map((f) => {
                const lows = Object.entries(f.answers).filter(([, v]) => v >= 1 && v <= 2);
                return (
                  <li key={f.feedbackId} className={`p-4 ${f.isLow ? "bg-rose-50/50" : ""}`}>
                    <button type="button" className="w-full text-left" onClick={() => setExpanded(expanded === f.feedbackId ? null : f.feedbackId)}
                      aria-expanded={expanded === f.feedbackId}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm">
                          <b>{f.elderlyName}</b>{" "}
                          <span className="text-slate-500">· {f.familyName}{f.respondentRelation ? ` (${f.respondentRelation})` : ""}</span>
                          {f.isLow && <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700">Cần liên hệ</span>}
                          {f.isLegacy && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">Phiếu cũ</span>}
                        </p>
                        <span className="flex items-center gap-3 text-sm">
                          <b className={f.overallScore <= 6 ? "text-rose-600" : f.overallScore <= 8 ? "text-amber-600" : "text-emerald-600"}>{f.overallScore}/10</b>
                          {f.expectationPercent != null && <span className="text-slate-600">{f.expectationPercent}% mong đợi</span>}
                          <span className="text-slate-600">Giới thiệu: {recommendLabel(f.recommend)}</span>
                        </span>
                      </div>
                      {lows.length > 0 && (
                        <p className="mt-1 text-xs text-rose-700">Điểm thấp: {lows.map(([k, v]) => `${questionText[k] ?? k} (${v}★)`).join("; ")}</p>
                      )}
                      {f.improveThing && <p className="mt-2 text-sm text-slate-800"><span className="text-slate-500">Cần cải thiện:</span> “{f.improveThing}”</p>}
                      {f.bestThing && <p className="mt-1 text-sm text-slate-800"><span className="text-slate-500">Hài lòng nhất:</span> “{f.bestThing}”</p>}
                      {f.comment && <p className="mt-1 text-sm text-slate-800">“{f.comment}”</p>}
                    </button>

                    {expanded === f.feedbackId && (
                      <div className="mt-3 grid gap-x-6 gap-y-1 rounded-lg border border-slate-200 bg-white p-3 text-xs sm:grid-cols-2">
                        {sections.flatMap((s) => s.questions.map((q, i) => {
                          const v = f.answers[q.key];
                          if (v === undefined) return null;
                          return (
                            <div key={q.key} className="flex items-center justify-between gap-2 py-0.5">
                              <span className="text-slate-600">{s.key}{i + 1}. {q.text}</span>
                              <span className={v > 0 && v <= 2 ? "font-semibold text-rose-600" : "text-slate-800"}>{v > 0 ? `${v}★` : SATISFACTION_LABELS[0]}</span>
                            </div>
                          );
                        }))}
                      </div>
                    )}

                    {f.staffRatings.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs text-slate-600">
                        {f.staffRatings.map((r) => (
                          <li key={r.staffId}>
                            👤 {r.staffName}: {r.stars}★{r.tags.length > 0 ? ` · ${r.tags.join(", ")}` : ""}{r.comment ? ` — ${r.comment}` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-1 text-[11px] text-slate-400">{new Date(f.updatedAt ?? f.createdAt).toLocaleString("vi-VN")}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  );
};

export default CenterFeedbackView;
