import { useLiveRefresh } from "../../services/useLiveRefresh";
import React, { useCallback, useEffect, useState } from "react";
import shuttleService, { DIRECTION_LABEL, SHUTTLE_STATUS } from "../../services/shuttleService";
import type { ShuttleDirection, ShuttleRegistration } from "../../services/shuttleService";
import { apiErrorMessage } from "../../lib/apiError";
import { useLanguage } from "../../i18n/LanguageContext";

const DIR_EN: Record<string,string> = { Pickup:"Morning pickup only", Dropoff:"Afternoon drop-off only", Both:"Morning pickup & afternoon drop-off" };
const ST_EN: Record<string,string> = { Pending:"Pending review", Approved:"Approved", Rejected:"Rejected", Cancelled:"Cancelled" };

interface Props {
  elderly: { elderlyId: number; fullName: string; address?: string }[];
}

/** Gia đình đăng ký / hủy dịch vụ đưa đón của trung tâm cho người thân. */
const FamilyShuttlePanel: React.FC<Props> = ({ elderly }) => {
  const { tr, lang } = useLanguage();
  const dirLabel = (d: ShuttleDirection) => (lang === "en" ? DIR_EN[d] : DIRECTION_LABEL[d]);
  const stLabel = (st: ShuttleRegistration["status"]) => (lang === "en" ? ST_EN[st] : SHUTTLE_STATUS[st].label);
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
    catch (err) { setError(apiErrorMessage(err, tr("Không tải được đăng ký đưa đón.","Could not load shuttle registrations."))); }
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
    if (address.trim().length < 5) return setError(tr("Vui lòng nhập địa chỉ đón / trả (ít nhất 5 ký tự).","Please enter a pickup / drop-off address (at least 5 characters)."));
    setBusy(true);
    setError("");
    try {
      const res = await shuttleService.register({ elderlyId: formFor, pickupAddress: address.trim(), direction, hasWheelchair, needsBoardingAssistance, notes: notes.trim() || undefined });
      setNotice(res.message || tr("Đã gửi đăng ký.","Registration sent."));
      setFormFor(null);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, tr("Không gửi được đăng ký.","Could not send the registration.")));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r: ShuttleRegistration) => {
    if (!window.confirm(tr(`Hủy dịch vụ đưa đón của ${r.elderlyName}?`,`Cancel the shuttle service for ${r.elderlyName}?`))) return;
    setBusy(true);
    setError("");
    try {
      const res = await shuttleService.cancel(r.registrationId);
      setNotice(res.message || tr("Đã hủy.","Cancelled."));
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, tr("Không hủy được.","Could not cancel.")));
    } finally {
      setBusy(false);
    }
  };

  if (elderly.length === 0) return null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="font-semibold text-slate-800">🚐 {tr("Dịch vụ đưa đón","Shuttle service")}</h3>
      <p className="mt-1 text-xs text-slate-500">
        {tr("Đăng ký địa chỉ và chiều đưa đón. Trung tâm xác nhận tuyến xe, lịch và phí trước khi duyệt. Mỗi lần đón / trả, gia đình nhận thông báo để xác nhận.","Register the address and direction. The center confirms the route, schedule and fee before approving. For each pickup / drop-off, the family receives a notification to confirm.")}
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
                      {dirLabel(r.direction)} · {r.pickupAddress}
                      {(r.hasWheelchair || r.needsBoardingAssistance) && <span className="block text-teal-700">{tr("Hỗ trợ","Assistance")}: {[r.hasWheelchair ? tr("xe lăn","wheelchair") : "", r.needsBoardingAssistance ? tr("lên / xuống xe","boarding / alighting") : ""].filter(Boolean).join(" · ")}</span>}
                      {r.reviewNote && <span className="block text-slate-500">{tr("Trung tâm","Center")}: {r.reviewNote}</span>}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-slate-500">{tr("Chưa đăng ký đưa đón (gia đình tự đưa đón).","No shuttle registered (family handles transport).")}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {r && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${SHUTTLE_STATUS[r.status].className}`}>{stLabel(r.status)}</span>}
                  {active ? (
                    <button type="button" disabled={busy} onClick={() => void cancel(r!)} className="rounded-md border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 disabled:opacity-50">{tr("Hủy","Cancel")}</button>
                  ) : (
                    formFor !== e.elderlyId && (
                      <button type="button" onClick={() => openForm(e)} className="rounded-md bg-teal-600 px-3 py-1 text-xs font-semibold text-white">{tr("Đăng ký","Register")}</button>
                    )
                  )}
                </div>
              </div>

              {formFor === e.elderlyId && (
                <form onSubmit={submit} className="mt-3 grid gap-3 rounded-lg bg-slate-50 p-3">
                  <label className="text-xs font-semibold text-slate-600">
                    {tr("Địa chỉ đón / trả *","Pickup / drop-off address *")}
                    <input value={address} maxLength={300} onChange={(ev) => setAddress(ev.target.value)} placeholder={tr("Số nhà, đường, phường, quận…","House no., street, ward, district…")}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
                  </label>
                  <fieldset className="text-xs font-semibold text-slate-600">
                    <legend>{tr("Chiều đưa đón *","Direction *")}</legend>
                    <div className="mt-1 flex flex-wrap gap-3 font-normal text-slate-700">
                      {(Object.keys(DIRECTION_LABEL) as ShuttleDirection[]).map((d) => (
                        <label key={d} className="flex items-center gap-1.5 text-sm">
                          <input type="radio" name={`dir-${e.elderlyId}`} checked={direction === d} onChange={() => setDirection(d)} /> {dirLabel(d)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset className="text-xs font-semibold text-slate-600">
                    <legend>{tr("Hỗ trợ khi lên / xuống xe","Boarding / alighting assistance")}</legend>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 font-normal text-slate-700">
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={hasWheelchair} onChange={(ev) => setHasWheelchair(ev.target.checked)} /> {tr("Có sử dụng xe lăn","Uses a wheelchair")}
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={needsBoardingAssistance} onChange={(ev) => setNeedsBoardingAssistance(ev.target.checked)} /> {tr("Cần nhân viên hỗ trợ lên / xuống xe","Needs staff help boarding / alighting")}
                      </label>
                    </div>
                  </fieldset>
                  <label className="text-xs font-semibold text-slate-600">
                    {tr("Ghi chú (không bắt buộc)","Notes (optional)")}
                    <input value={notes} maxLength={500} onChange={(ev) => setNotes(ev.target.value)} placeholder={tr("Ví dụ: đón ở cổng sau, cụ đi xe lăn…","E.g. pick up at the back gate, uses a wheelchair…")}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
                  </label>
                  <div className="flex gap-2">
                    <button type="submit" disabled={busy} className="rounded-md bg-teal-600 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? tr("Đang gửi…","Sending…") : tr("Gửi đăng ký","Submit registration")}</button>
                    <button type="button" onClick={() => setFormFor(null)} className="rounded-md border px-4 py-1.5 text-sm">{tr("Hủy","Cancel")}</button>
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
