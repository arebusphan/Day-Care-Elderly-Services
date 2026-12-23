import React, { useEffect, useMemo, useState } from "react";
import careLogService, { type AdditionalServiceCareItem, type StaffElderlyToday } from "../../services/careLogService";

type Tab = "select" | "pending" | "history";
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const money = (amount: number) => `${amount.toLocaleString("vi-VN")} ₫`;

const AdditionalServicesView: React.FC = () => {
  const [people, setPeople] = useState<StaffElderlyToday[]>([]);
  const [elderlyId, setElderlyId] = useState<number | "">("");
  const [services, setServices] = useState<AdditionalServiceCareItem[]>([]);
  const [tab, setTab] = useState<Tab>("select");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const date = today();

  const loadPeople = async () => {
    setLoading(true); setError("");
    try {
      const list = await careLogService.getTodayElderly();
      setPeople(list);
      setElderlyId((current) => current !== "" && list.some((person) => person.elderlyId === current) ? current : list[0]?.elderlyId ?? "");
    } catch (e: any) { setError(e?.response?.data?.message || "Không tải được danh sách người cao tuổi."); }
    finally { setLoading(false); }
  };

  const loadServices = async (id: number | "" = elderlyId) => {
    if (id === "") { setServices([]); return; }
    setError("");
    try { setServices(await careLogService.getAdditionalServices(id, date)); }
    catch (e: any) { setError(e?.response?.data?.message || "Không tải được danh mục dịch vụ."); }
  };

  useEffect(() => { void loadPeople(); }, []);
  useEffect(() => { void loadServices(elderlyId); }, [elderlyId]);

  const available = useMemo(() => services.filter((service) => !service.isRecorded), [services]);
  const pending = useMemo(() => services.filter((service) => service.isRecorded && service.paymentStatus === "Pending"), [services]);
  const history = useMemo(() => services.filter((service) => service.isRecorded && service.paymentStatus !== "Pending"), [services]);
  const selected = people.find((person) => person.elderlyId === elderlyId);

  const addToPending = async (service: AdditionalServiceCareItem) => {
    if (elderlyId === "") return;
    setBusy(service.addServiceId); setError(""); setNotice("");
    try {
      await careLogService.recordAdditionalService(elderlyId, service.addServiceId);
      setNotice(`Đã thêm ${service.serviceName} vào danh sách chờ thanh toán.`);
      setTab("pending");
      await loadServices(elderlyId);
    } catch (e: any) { setError(e?.response?.data?.message || "Không thêm được dịch vụ vào danh sách chờ."); }
    finally { setBusy(null); }
  };

  const confirmPayment = async (service: AdditionalServiceCareItem) => {
    if (!service.careLogId) return;
    if (!window.confirm(`Xác nhận gia đình đã thanh toán ${money(service.priceAmount)} cho ${service.serviceName}?`)) return;
    setBusy(service.careLogId); setError(""); setNotice("");
    try {
      await careLogService.confirmAdditionalServicePayment(service.careLogId, "Thanh toán tại trung tâm");
      setNotice("Đã xác nhận thanh toán và lưu dịch vụ vào lịch sử.");
      await loadServices(elderlyId);
    } catch (e: any) { setError(e?.response?.data?.message || "Không xác nhận được thanh toán."); }
    finally { setBusy(null); }
  };

  const tabButton = (key: Tab, label: string, count: number) => (
    <button key={key} type="button" onClick={() => setTab(key)} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${tab === key ? "bg-teal-700 text-white" : "bg-white text-slate-600 hover:bg-slate-100"}`}>
      {label}<span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${tab === key ? "bg-white/20" : "bg-slate-100"}`}>{count}</span>
    </button>
  );

  const rows = tab === "select" ? available : tab === "pending" ? pending : history;
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header>
        <p className="text-sm font-semibold text-teal-700">QUẢN LÝ DỊCH VỤ TẠI TRUNG TÂM</p>
        <h2 className="mt-1 text-2xl font-bold text-slate-900">Dịch vụ bổ sung & thanh toán</h2>
        <p className="mt-1 text-sm text-slate-600">Chọn dịch vụ cho người cao tuổi, đưa khoản cần thu vào danh sách chờ; khi gia đình thanh toán cuối ngày, xác nhận để lưu lịch sử.</p>
      </header>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <label className="block text-sm font-semibold text-slate-700">Người cao tuổi đang có mặt hôm nay
          <select value={elderlyId} onChange={(event) => { setElderlyId(event.target.value ? Number(event.target.value) : ""); setTab("select"); }} disabled={loading} className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal md:max-w-xl">
            <option value="">{loading ? "Đang tải danh sách…" : "Chọn người cao tuổi"}</option>
            {people.map((person) => <option key={person.elderlyId} value={person.elderlyId}>{person.fullName}</option>)}
          </select>
        </label>
        {selected && <p className="mt-2 text-xs text-slate-500">Đang thao tác với dịch vụ của <b>{selected.fullName}</b> · {date}</p>}
      </section>

      <nav aria-label="Quản lý dịch vụ" className="flex flex-wrap gap-2">
        {tabButton("select", "Chọn dịch vụ", available.length)}
        {tabButton("pending", "Chờ thanh toán", pending.length)}
        {tabButton("history", "Lịch sử đã thu", history.filter((service) => service.paymentStatus === "Paid").length)}
      </nav>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-lg font-bold text-slate-900">{tab === "select" ? "Danh mục dịch vụ trung tâm" : tab === "pending" ? "Các khoản gia đình cần thanh toán" : "Lịch sử dịch vụ trong ngày"}</h3>
        {elderlyId === "" ? <p className="mt-4 rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">Chọn người cao tuổi để xem dịch vụ.</p>
          : rows.length === 0 ? <p className="mt-4 rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">{tab === "select" ? "Đã thêm toàn bộ dịch vụ khả dụng cho hôm nay." : tab === "pending" ? "Không có khoản nào đang chờ thanh toán." : "Chưa có dịch vụ nào trong lịch sử hôm nay."}</p>
          : <div className="mt-3 divide-y divide-slate-100">{rows.map((service) => <article key={service.addServiceId} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="font-semibold text-slate-900">{service.serviceName}</p><p className="mt-1 text-sm text-slate-600">{money(service.priceAmount)} {service.priceUnit} · {service.registrationSource}</p>
                {service.paymentStatus === "Included" && <p className="mt-1 text-xs text-sky-700">Đã nằm trong hóa đơn gói, không thu riêng.</p>}
                {service.paymentStatus === "Paid" && <p className="mt-1 text-xs text-emerald-700">Đã thu lúc {service.paymentConfirmedAt ? new Date(service.paymentConfirmedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "đã xác nhận"}</p>}
              </div>
              {selected?.canWrite === false ? null : tab === "select" ? <button type="button" disabled={busy === service.addServiceId} onClick={() => void addToPending(service)} className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy === service.addServiceId ? "Đang thêm…" : "Thêm dịch vụ vào chờ thu"}</button>
                : tab === "pending" ? <button type="button" disabled={busy === service.careLogId} onClick={() => void confirmPayment(service)} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy === service.careLogId ? "Đang xác nhận…" : `Xác nhận đã thu · ${money(service.priceAmount)}`}</button>
                  : <span className={`rounded-full px-3 py-1 text-xs font-semibold ${service.paymentStatus === "Paid" ? "bg-emerald-50 text-emerald-700" : "bg-sky-50 text-sky-700"}`}>{service.paymentStatus === "Paid" ? "Đã thu tiền" : "Đã sử dụng"}</span>}
            </article>)}</div>}
      </section>
    </div>
  );
};

export default AdditionalServicesView;
