import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Bus, CalendarDays, CheckCircle2, CircleDollarSign, Clock3, PackageCheck, RotateCcw, XCircle } from "lucide-react";
import familyServicesService, { type FamilyAddServiceRegistration, type FamilyPackageRegistration } from "../../services/familyServicesService";
import shuttleService, { DIRECTION_LABEL, SHUTTLE_STATUS, type ShuttleRegistration } from "../../services/shuttleService";
import { apiErrorMessage } from "../../lib/apiError";
import { useLanguage } from "../../i18n/LanguageContext";
import { contentEn } from "../../i18n/contentEn";

const DIRECTION_EN: Record<string,string> = { Pickup:"Morning pickup only", Dropoff:"Afternoon drop-off only", Both:"Morning pickup & afternoon drop-off" };
const SHUTTLE_STATUS_EN: Record<string,string> = { Pending:"Pending review", Approved:"Approved", Rejected:"Rejected", Cancelled:"Cancelled" };
const PACKAGE_STATUS_EN: Record<string,string> = { Confirmed:"In use", Pending:"Pending payment", Cancelled:"Cancelled" };
const ADD_STATUS_EN: Record<string,string> = { Pending:"Awaiting center confirmation", Approved:"Confirmed", Rejected:"Center cannot serve", Cancelled:"Cancelled", Completed:"Completed" };

interface Props {
  onNavigateToPackages: () => void;
  onNavigateToAddServices: () => void;
  onNavigateToBilling: () => void;
}

type ServiceFilter = "all" | "packages" | "additional" | "transport";

const PACKAGE_STATUS: Record<string, { label: string; className: string }> = {
  Confirmed: { label: "Đang sử dụng", className: "border-teal-200 bg-teal-50 text-teal-800" },
  Pending: { label: "Chờ thanh toán", className: "border-amber-200 bg-amber-50 text-amber-800" },
  Cancelled: { label: "Đã hủy", className: "border-slate-200 bg-slate-100 text-slate-600" },
};

const ADD_SERVICE_STATUS: Record<string, { label: string; className: string }> = {
  Pending: { label: "Chờ trung tâm xác nhận", className: "border-amber-200 bg-amber-50 text-amber-800" },
  Approved: { label: "Đã xác nhận", className: "border-teal-200 bg-teal-50 text-teal-800" },
  Rejected: { label: "Trung tâm chưa thể phục vụ", className: "border-rose-200 bg-rose-50 text-rose-800" },
  Cancelled: { label: "Đã hủy", className: "border-slate-200 bg-slate-100 text-slate-600" },
  Completed: { label: "Đã hoàn tất", className: "border-blue-200 bg-blue-50 text-blue-800" },
};

const formatDate = (value: string | null | undefined, locale = "vi-VN", unknown = "Chưa xác định") => {
  if (!value) return unknown;
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(locale).format(date);
};

const FamilyMyServicesView: React.FC<Props> = ({ onNavigateToPackages, onNavigateToAddServices, onNavigateToBilling }) => {
  const { tr, lang, locale } = useLanguage();
  const cx = (v?: string | null) => contentEn(lang, v);
  const en = lang === "en";
  const money = (amount: number) => `${new Intl.NumberFormat(locale).format(amount)} ${tr("đ", "VND")}`;
  const fmt = (v: string | null | undefined) => formatDate(v, locale, tr("Chưa xác định", "Not specified"));
  const [packages, setPackages] = useState<FamilyPackageRegistration[]>([]);
  const [additional, setAdditional] = useState<FamilyAddServiceRegistration[]>([]);
  const [transport, setTransport] = useState<ShuttleRegistration[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ServiceFilter>("all");
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    Promise.allSettled([
      familyServicesService.packages(),
      familyServicesService.addServiceRegistrations(),
      shuttleService.mine(),
    ]).then((results) => {
      const messages: string[] = [];
      const packageResult = results[0];
      if (packageResult.status === "fulfilled" && packageResult.value.success) setPackages(packageResult.value.data ?? []);
      else messages.push(packageResult.status === "rejected" ? apiErrorMessage(packageResult.reason, tr("Không tải được các gói dịch vụ.","Could not load service packages.")) : packageResult.value.message || tr("Không tải được các gói dịch vụ.","Could not load service packages."));

      const additionalResult = results[1];
      if (additionalResult.status === "fulfilled" && additionalResult.value.success) setAdditional(additionalResult.value.data ?? []);
      else messages.push(additionalResult.status === "rejected" ? apiErrorMessage(additionalResult.reason, tr("Không tải được dịch vụ bổ sung.","Could not load additional services.")) : additionalResult.value.message || tr("Không tải được dịch vụ bổ sung.","Could not load additional services."));

      const transportResult = results[2];
      if (transportResult.status === "fulfilled" && transportResult.value.success) setTransport(transportResult.value.data ?? []);
      else messages.push(transportResult.status === "rejected" ? apiErrorMessage(transportResult.reason, tr("Không tải được đăng ký đưa đón.","Could not load shuttle registrations.")) : transportResult.value.message || tr("Không tải được đăng ký đưa đón.","Could not load shuttle registrations."));

      setErrors(messages);
      setLoading(false);
    });
  }, []);

  const activeCounts = useMemo(() => ({
    packages: packages.filter((item) => item.status === "Confirmed").length,
    additional: additional.filter((item) => item.status === "Pending" || item.status === "Approved").length,
    transport: transport.filter((item) => item.status === "Pending" || item.status === "Approved").length,
  }), [packages, additional, transport]);

  const cancelAdditional = async (registration: FamilyAddServiceRegistration) => {
    if (!window.confirm(tr(`Hủy yêu cầu ${registration.serviceName} cho ${registration.elderlyName}?`,`Cancel the request for ${registration.serviceName} for ${registration.elderlyName}?`))) return;
    setCancellingId(registration.addServiceRegistrationId);
    setNotice("");
    try {
      const response = await familyServicesService.cancelAddServiceRegistration(registration.addServiceRegistrationId);
      if (!response.success || !response.data) {
        setNotice(response.message || tr("Chưa hủy được yêu cầu.","Could not cancel the request."));
        return;
      }
      setAdditional((items) => items.map((item) => item.addServiceRegistrationId === registration.addServiceRegistrationId ? response.data! : item));
      setNotice(tr("Đã hủy yêu cầu dịch vụ bổ sung.","Additional service request cancelled."));
    } catch (error) {
      setNotice(apiErrorMessage(error, tr("Chưa hủy được yêu cầu.","Could not cancel the request.")));
    } finally {
      setCancellingId(null);
    }
  };

  const showPackages = filter === "all" || filter === "packages";
  const showAdditional = filter === "all" || filter === "additional";
  const showTransport = filter === "all" || filter === "transport";
  const itemCount = packages.length + additional.length + transport.length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 via-white to-white p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-teal-700">{tr("Không gian gia đình","Family space")}</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">{tr("Dịch vụ của tôi","My services")}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{tr("Theo dõi gói đã mua và các yêu cầu dịch vụ. Mỗi dịch vụ đều hiển thị người thân được đăng ký.","Track purchased packages and service requests. Each service shows the relative it is registered for.")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onNavigateToPackages} className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">{tr("Mua gói dịch vụ","Buy a package")}</button>
            <button type="button" onClick={onNavigateToAddServices} className="rounded-xl border border-teal-200 bg-white px-4 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-50">{tr("Dịch vụ bổ sung","Additional services")}</button>
          </div>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-sm text-slate-500"><span>{tr("Gói đang sử dụng","Packages in use")}</span><PackageCheck size={18} className="text-teal-700" /></div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{activeCounts.packages}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-sm text-slate-500"><span>{tr("Yêu cầu bổ sung đang mở","Open additional requests")}</span><Clock3 size={18} className="text-amber-600" /></div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{activeCounts.additional}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-sm text-slate-500"><span>{tr("Đăng ký đưa đón đang mở","Open shuttle registrations")}</span><Bus size={18} className="text-sky-700" /></div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{activeCounts.transport}</p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={tr("Lọc dịch vụ","Filter services")}>
        {([
          ["all", `${tr("Tất cả","All")} (${itemCount})`],
          ["packages", `${tr("Gói dịch vụ","Packages")} (${packages.length})`],
          ["additional", `${tr("Dịch vụ bổ sung","Additional services")} (${additional.length})`],
          ["transport", `${tr("Đưa đón","Shuttle")} (${transport.length})`],
        ] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)} className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${filter === key ? "border-teal-700 bg-teal-700 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"}`}>
            {label}
          </button>
        ))}
      </div>

      {notice && <div role="status" className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}
      {errors.map((error) => <div key={error} role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>)}
      {loading && <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">{tr("Đang tải dịch vụ của gia đình…","Loading your family's services…")}</div>}

      {!loading && itemCount === 0 && errors.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <PackageCheck size={30} className="mx-auto text-slate-400" />
          <h3 className="mt-3 font-semibold text-slate-800">{tr("Chưa có dịch vụ nào","No services yet")}</h3>
          <p className="mt-1 text-sm text-slate-500">{tr("Đăng ký gói hoặc gửi yêu cầu dịch vụ cho một hồ sơ người thân.","Register a package or send a service request for a relative profile.")}</p>
          <button type="button" onClick={onNavigateToPackages} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">{tr("Chọn gói dịch vụ","Choose a package")} <ArrowRight size={16} /></button>
        </div>
      )}

      {showPackages && packages.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2"><PackageCheck size={18} className="text-teal-700" /><h3 className="font-bold text-slate-900">{tr("Gói dịch vụ","Packages")}</h3></div>
          {packages.map((item) => {
            const status = PACKAGE_STATUS[item.status] ?? { label: item.status, className: "border-slate-200 bg-slate-100 text-slate-600" };
            return (
              <article key={item.registrationId} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <span className="inline-flex rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-800">{item.elderlyName}</span>
                    <h4 className="mt-2 text-lg font-bold text-slate-900">{cx(item.packageName)}</h4>
                    <p className="mt-1 text-xs text-slate-500">{tr("Mã đăng ký","Registration code")}: {item.registrationCode}</p>
                  </div>
                  <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${status.className}`}>
                    {item.status === "Confirmed" ? <CheckCircle2 size={14} /> : item.status === "Cancelled" ? <XCircle size={14} /> : <Clock3 size={14} />}
                    {en ? (PACKAGE_STATUS_EN[item.status] ?? status.label) : status.label}
                  </span>
                </div>
                <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
                  <p className="flex items-center gap-2 text-slate-600"><CalendarDays size={16} className="text-slate-400" /> {fmt(item.startDate)}{item.endDate ? ` – ${fmt(item.endDate)}` : ` – ${tr("Chưa có ngày kết thúc","No end date")}`}</p>
                  <p className="flex items-center gap-2 text-slate-600"><RotateCcw size={16} className="text-slate-400" /> {item.registrationType === "monthly" ? tr("Theo tháng","Monthly") : tr("Theo ngày","Daily")}</p>
                  <p className="flex items-center gap-2 font-semibold text-slate-800"><CircleDollarSign size={16} className="text-slate-400" /> {money(item.totalAmount)}</p>
                </div>
                {item.status === "Pending" && <button type="button" onClick={onNavigateToBilling} className="mt-3 text-sm font-semibold text-teal-700 hover:underline">{tr("Xem thanh toán và hóa đơn","View payment and invoices")}</button>}
              </article>
            );
          })}
        </section>
      )}

      {showAdditional && additional.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2"><CheckCircle2 size={18} className="text-teal-700" /><h3 className="font-bold text-slate-900">{tr("Dịch vụ bổ sung","Additional services")}</h3></div>
          {additional.map((item) => {
            const status = ADD_SERVICE_STATUS[item.status] ?? { label: item.status, className: "border-slate-200 bg-slate-100 text-slate-600" };
            return (
              <article key={item.addServiceRegistrationId} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <span className="inline-flex rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-800">{tr("Dành cho","For")}: {item.elderlyName}</span>
                    <p className="mt-2 text-xs font-semibold text-teal-700">{cx(item.category)}</p>
                    <h4 className="mt-0.5 text-lg font-bold text-slate-900">{cx(item.serviceName)}</h4>
                    <p className="mt-1 text-xs text-slate-500">{tr("Gửi yêu cầu ngày","Requested on")} {fmt(item.createdAt)}</p>
                  </div>
                  <span className={`inline-flex w-fit rounded-full border px-3 py-1.5 text-xs font-semibold ${status.className}`}>{en ? (ADD_STATUS_EN[item.status] ?? status.label) : status.label}</span>
                </div>
                {item.requestNote && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600"><b>{tr("Ghi chú","Note")}:</b> {item.requestNote}</p>}
                {item.centerNote && <p className="mt-2 rounded-xl bg-teal-50 p-3 text-sm text-teal-900"><b>{tr("Phản hồi trung tâm","Center response")}:</b> {item.centerNote}</p>}
                {item.status === "Pending" && <button type="button" disabled={cancellingId === item.addServiceRegistrationId} onClick={() => void cancelAdditional(item)} className="mt-3 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">{cancellingId === item.addServiceRegistrationId ? tr("Đang hủy…","Cancelling…") : tr("Hủy yêu cầu","Cancel request")}</button>}
              </article>
            );
          })}
        </section>
      )}

      {showTransport && transport.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2"><Bus size={18} className="text-sky-700" /><h3 className="font-bold text-slate-900">{tr("Dịch vụ đưa đón","Shuttle service")}</h3></div>
          {transport.map((item) => {
            const status = SHUTTLE_STATUS[item.status] ?? { label: item.status, className: "bg-slate-100 text-slate-600" };
            return (
              <article key={item.registrationId} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-800">{tr("Dành cho","For")}: {item.elderlyName}</span>
                    <h4 className="mt-2 font-bold text-slate-900">{en ? (DIRECTION_EN[item.direction] ?? DIRECTION_LABEL[item.direction]) : DIRECTION_LABEL[item.direction]}</h4>
                    <p className="mt-1 text-sm text-slate-600">{item.pickupAddress}</p>
                    <p className="mt-1 text-xs text-slate-500">{tr("Đăng ký ngày","Registered on")} {fmt(item.createdAt)}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${status.className}`}>{en ? (SHUTTLE_STATUS_EN[item.status] ?? status.label) : status.label}</span>
                </div>
                {item.reviewNote && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{tr("Phản hồi trung tâm","Center response")}: {item.reviewNote}</p>}
                <button type="button" onClick={onNavigateToAddServices} className="mt-3 text-sm font-semibold text-teal-700 hover:underline">{tr("Quản lý đăng ký đưa đón","Manage shuttle registrations")}</button>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};

export default FamilyMyServicesView;
