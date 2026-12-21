import { useLiveRefresh } from "../../services/useLiveRefresh";
import React, { useCallback, useEffect, useState } from "react";
import shuttleService, { DIRECTION_LABEL, SHUTTLE_STATUS } from "../../services/shuttleService";
import type { ShuttleDirection, ShuttleRegistration } from "../../services/shuttleService";
import { apiErrorMessage } from "../../lib/apiError";

interface Props {
  elderly: { elderlyId: number; fullName: string; address?: string }[];
}

/** Gia đình đăng ký / hủy dịch vụ đưa đón của trung tâm cho người thân. */
const FamilyShuttlePanel: React.FC<Props> = ({ elderly }) => {
  const [items, setItems] = useState<ShuttleRegistration[]>([]);
  const [formFor, setFormFor] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  const [direction, setDirection] = useState<ShuttleDirection>("Both");
  const [hasWheelchair, setHasWheelchair] = useState(false);
  const [needsBoardingAssistance, setNeedsBoardingAssistance] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try { setItems((await shuttleService.mine()).data ?? []); }
    catch (err) { setError(apiErrorMessage(err, "Không tải được đăng ký đưa đón.")); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(["attendance"], load);

  // Đăng ký hiện hành của từng cụ (đang chờ / đã duyệt), không có thì đăng ký gần nhất
  const currentOf = (id: number) =>
    items.find((i) => i.elderlyId === id && (i.status === "Pending" || i.status === "Approved"))
    ?? items.find((i) => i.elderlyId === id);

  const openForm = (e: Props["elderly"][number]) => {
    setFormFor(e.elderlyId);
    setAddress(e.address ?? "");
    setDirection("Both");
    setHasWheelchair(false);
    setNeedsBoardingAssistance(false);
    setNotes("");
    setError("");
    setNotice("");
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (formFor === null) return;
    // Cùng quy tắc với BE: địa chỉ 5–300 ký tự
    if (address.trim().length < 5) return setError("Vui lòng nhập địa chỉ đón / trả (ít nhất 5 ký tự).");
    setBusy(true);
    setError("");
    try {
      const res = await shuttleService.register({ elderlyId: formFor, pickupAddress: address.trim(), direction, hasWheelchair, needsBoardingAssistance, notes: notes.trim() || undefined });
      setNotice(res.message || "Đã gửi đăng ký.");
      setFormFor(null);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "Không gửi được đăng ký."));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r: ShuttleRegistration) => {
    if (!window.confirm(`Hủy dịch vụ đưa đón của ${r.elderlyName}?`)) return;
    setBusy(true);
    setError("");
    try {
      const res = await shuttleService.cancel(r.registrationId);
      setNotice(res.message || "Đã hủy.");
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "Không hủy được."));
    } finally {
      setBusy(false);
    }
  };

  if (elderly.length === 0) return null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="font-semibold text-slate-800">🚐 Dịch vụ đưa đón</h3>
      <p className="mt-1 text-xs text-slate-500">
        Đăng ký địa chỉ và chiều đưa đón. Trung tâm xác nhận tuyến xe, lịch và phí trước khi duyệt. Mỗi lần đón / trả, gia đình nhận thông báo để xác nhận.
      </p>
      {error && <div role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="mt-3 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}

      <ul className="mt-3 divide-y divide-slate-100">
        {elderly.map((e) => {
          const r = currentOf(e.elderlyId);
          const active = r && (r.status === "Pending" || r.status === "Approved");
          return (
            <li key={e.elderlyId} className="py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-slate-800">{e.fullName}</p>
                  {r ? (
                    <p className="mt-0.5 text-xs text-slate-600">
                      {DIRECTION_LABEL[r.direction]} · {r.pickupAddress}
                      {(r.hasWheelchair || r.needsBoardingAssistance) && <span className="block text-teal-700">Hỗ trợ: {[r.hasWheelchair ? "xe lăn" : "", r.needsBoardingAssistance ? "lên / xuống xe" : ""].filter(Boolean).join(" · ")}</span>}
                      {r.reviewNote && <span className="block text-slate-500">Trung tâm: {r.reviewNote}</span>}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-slate-500">Chưa đăng ký đưa đón (gia đình tự đưa đón).</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {r && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${SHUTTLE_STATUS[r.status].className}`}>{SHUTTLE_STATUS[r.status].label}</span>}
                  {active ? (
                    <button type="button" disabled={busy} onClick={() => void cancel(r!)} className="rounded-md border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 disabled:opacity-50">Hủy</button>
                  ) : (
                    formFor !== e.elderlyId && (
                      <button type="button" onClick={() => openForm(e)} className="rounded-md bg-teal-600 px-3 py-1 text-xs font-semibold text-white">Đăng ký</button>
                    )
                  )}
                </div>
              </div>

              {formFor === e.elderlyId && (
                <form onSubmit={submit} className="mt-3 grid gap-3 rounded-lg bg-slate-50 p-3">
                  <label className="text-xs font-semibold text-slate-600">
                    Địa chỉ đón / trả *
                    <input value={address} maxLength={300} onChange={(ev) => setAddress(ev.target.value)} placeholder="Số nhà, đường, phường, quận…"
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
                  </label>
                  <fieldset className="text-xs font-semibold text-slate-600">
                    <legend>Chiều đưa đón *</legend>
                    <div className="mt-1 flex flex-wrap gap-3 font-normal text-slate-700">
                      {(Object.keys(DIRECTION_LABEL) as ShuttleDirection[]).map((d) => (
                        <label key={d} className="flex items-center gap-1.5 text-sm">
                          <input type="radio" name={`dir-${e.elderlyId}`} checked={direction === d} onChange={() => setDirection(d)} /> {DIRECTION_LABEL[d]}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset className="text-xs font-semibold text-slate-600">
                    <legend>Hỗ trợ khi lên / xuống xe</legend>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 font-normal text-slate-700">
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={hasWheelchair} onChange={(ev) => setHasWheelchair(ev.target.checked)} /> Có sử dụng xe lăn
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={needsBoardingAssistance} onChange={(ev) => setNeedsBoardingAssistance(ev.target.checked)} /> Cần nhân viên hỗ trợ lên / xuống xe
                      </label>
                    </div>
                  </fieldset>
                  <label className="text-xs font-semibold text-slate-600">
                    Ghi chú (không bắt buộc)
                    <input value={notes} maxLength={500} onChange={(ev) => setNotes(ev.target.value)} placeholder="Ví dụ: đón ở cổng sau, cụ đi xe lăn…"
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
                  </label>
                  <div className="flex gap-2">
                    <button type="submit" disabled={busy} className="rounded-md bg-teal-600 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Đang gửi…" : "Gửi đăng ký"}</button>
                    <button type="button" onClick={() => setFormFor(null)} className="rounded-md border px-4 py-1.5 text-sm">Hủy</button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default FamilyShuttlePanel;
