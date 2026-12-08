import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Bus, HeartHandshake, MessageCircle, Utensils, X } from "lucide-react";
import FamilyShuttlePanel from "./FamilyShuttlePanel";
import addServiceService, { DEFAULT_ADD_SERVICES, type AddService } from "../../services/addServiceService";
import familyServicesService from "../../services/familyServicesService";
import elderlyService from "../../services/elderlyService";
import { apiErrorMessage } from "../../lib/apiError";
import type { ElderlyProfileDto } from "../../types/elderly";

interface Props {
  onNavigateToMessages: () => void;
  onNavigateToMyServices: () => void;
  onNavigateToProfile: () => void;
  onReturnToRegistration?: () => void;
}

const FamilyAdditionalServicesView: React.FC<Props> = ({ onNavigateToMessages, onNavigateToMyServices, onNavigateToProfile, onReturnToRegistration }) => {
  const [services, setServices] = useState<AddService[]>(DEFAULT_ADD_SERVICES);
  const [elderly, setElderly] = useState<ElderlyProfileDto[]>([]);
  const [elderlyError, setElderlyError] = useState("");
  const [serviceToRequest, setServiceToRequest] = useState<AddService | null>(null);
  const [requestingElderlyId, setRequestingElderlyId] = useState("");
  const [requestNote, setRequestNote] = useState("");
  const [requestError, setRequestError] = useState("");
  const [requestSuccess, setRequestSuccess] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const shuttleSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    addServiceService.list()
      .then((response) => {
        if (response.success && response.data?.length) setServices(response.data);
      })
      .catch(() => {
        // Danh mục cố định đã có sẵn trong FE nên vẫn hiển thị được khi API chưa sẵn sàng.
      });

    elderlyService.getMyElderlyProfiles()
      .then((response) => {
        if (response.success && response.data) setElderly(response.data);
        else setElderlyError(response.message || "Không tải được hồ sơ người thân.");
      })
      .catch((error: unknown) => setElderlyError(apiErrorMessage(error, "Không tải được hồ sơ người thân.")));
  }, []);

  const handleServiceRequest = (service: AddService) => {
    if (service.code === "SHUTTLE") {
      shuttleSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setRequestError("");
    setRequestSuccess("");
    setRequestNote("");
    setRequestingElderlyId(elderly[0] ? String(elderly[0].elderlyId) : "");
    setServiceToRequest(service);
  };

  const submitServiceRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!serviceToRequest || !requestingElderlyId) {
      setRequestError("Vui lòng chọn người thân để gắn dịch vụ.");
      return;
    }

    setSubmittingRequest(true);
    setRequestError("");
    try {
      const response = await familyServicesService.requestAddService({
        serviceCode: serviceToRequest.code,
        elderlyId: Number(requestingElderlyId),
        requestNote: requestNote.trim() || undefined,
      });
      if (!response.success) {
        setRequestError(response.message || "Chưa gửi được yêu cầu dịch vụ.");
        return;
      }
      setServiceToRequest(null);
      setRequestSuccess(`Đã gửi yêu cầu “${serviceToRequest.serviceName}”. Yêu cầu đã được gắn với người thân đã chọn.`);
      setRequestNote("");
    } catch (error) {
      setRequestError(apiErrorMessage(error, "Chưa gửi được yêu cầu dịch vụ."));
    } finally {
      setSubmittingRequest(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 to-white p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wide text-teal-700">Hỗ trợ thêm cho gia đình</p>
        <h2 className="mt-1 text-2xl font-bold text-slate-900">Dịch vụ bổ sung</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Chọn dịch vụ cần thiết; giá tính theo ngày, lượt, lần hoặc suất ăn. Trung tâm sẽ xác nhận lịch phục vụ.
        </p>
        {onReturnToRegistration && <button type="button" onClick={onReturnToRegistration} className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800">← Quay lại đăng ký gói</button>}
      </header>

      {requestSuccess && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
          <span>{requestSuccess} Trung tâm sẽ xác nhận phạm vi phục vụ và chi phí.</span>
          <button type="button" onClick={onNavigateToMyServices} className="font-semibold underline underline-offset-2">Xem dịch vụ của tôi</button>
        </div>
      )}

      <section aria-label="Danh sách dịch vụ bổ sung" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((service) => {
            const Icon = service.code === "SHUTTLE" ? Bus : service.category === "Dinh dưỡng" ? Utensils : HeartHandshake;
            const iconClass = service.code === "SHUTTLE"
              ? "bg-sky-50 text-sky-700"
              : service.category === "Dinh dưỡng"
                ? "bg-amber-50 text-amber-700"
                : "bg-teal-50 text-teal-700";

            return (
              <article key={service.addServiceId} className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className={`rounded-xl p-3 ${iconClass}`}><Icon size={20} /></span>
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-teal-700">{service.category}</span>
                    <h3 className="mt-0.5 font-bold leading-5 text-slate-900">{service.serviceName}</h3>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-6 text-slate-600">{service.description}</p>

                <div className="mt-4 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Nội dung hỗ trợ</p>
                  <ul className="mt-2 space-y-2">
                    {service.details.map((detail) => (
                      <li key={detail} className="flex gap-2 text-sm leading-5 text-slate-600">
                        <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-teal-500" />
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                  <p><span className="font-semibold text-slate-700">Phù hợp:</span> {service.targetAudience}</p>
                  <p className="mt-1"><span className="font-semibold text-slate-700">Giá tham khảo:</span> {service.priceAmount ? `${service.priceAmount.toLocaleString("vi-VN")} đ / ${service.priceUnit}` : service.priceNote}</p>
                </div>

                {service.code === "SHUTTLE" ? (
                  <button
                    type="button"
                    onClick={() => handleServiceRequest(service)}
                    className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
                  >
                    Đăng ký xe đưa đón <ArrowRight size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleServiceRequest(service)}
                    className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    <MessageCircle size={16} /> Đăng ký cho người thân
                  </button>
                )}
              </article>
            );
          })}
      </section>

      <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
        Nội dung chăm sóc được thống nhất theo hồ sơ và hướng dẫn gia đình cung cấp; dịch vụ không thay thế chẩn đoán hoặc điều trị của bác sĩ.
      </aside>

      {elderlyError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{elderlyError}</div>}
      {!elderlyError && elderly.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          Thêm hồ sơ người thân trước khi đăng ký dịch vụ bổ sung.
          <button type="button" onClick={onNavigateToProfile} className="ml-2 font-semibold text-teal-700 underline">Tạo hồ sơ</button>
        </div>
      )}
      {!elderlyError && (
        <section ref={shuttleSectionRef} className="scroll-mt-6">
          <FamilyShuttlePanel elderly={elderly.map((person) => ({ elderlyId: person.elderlyId, fullName: person.fullName, address: person.address }))} />
        </section>
      )}

      {serviceToRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !submittingRequest) setServiceToRequest(null);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="add-service-dialog-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-teal-700">Yêu cầu dịch vụ</p>
                <h3 id="add-service-dialog-title" className="mt-1 text-xl font-bold text-slate-900">{serviceToRequest.serviceName}</h3>
              </div>
              <button type="button" onClick={() => setServiceToRequest(null)} disabled={submittingRequest} aria-label="Đóng" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"><X size={18} /></button>
            </div>

            <p className="mt-3 text-sm leading-6 text-slate-600">Chọn người thân để lưu dịch vụ đúng hồ sơ. Trung tâm sẽ liên hệ xác nhận kế hoạch và chi phí trước khi phục vụ.</p>

            {elderly.length > 0 ? (
              <form onSubmit={submitServiceRequest} className="mt-5 space-y-4">
                <label className="block text-sm font-semibold text-slate-700">
                  Dịch vụ dành cho người thân *
                  <select value={requestingElderlyId} onChange={(event) => setRequestingElderlyId(event.target.value)} required className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100">
                    <option value="">Chọn người thân</option>
                    {elderly.map((person) => <option key={person.elderlyId} value={person.elderlyId}>{person.fullName}</option>)}
                  </select>
                </label>

                <label className="block text-sm font-semibold text-slate-700">
                  Ghi chú cho trung tâm <span className="font-normal text-slate-400">(không bắt buộc)</span>
                  <textarea value={requestNote} onChange={(event) => setRequestNote(event.target.value)} maxLength={500} rows={3} placeholder="Ví dụ: thời gian mong muốn hoặc lưu ý chăm sóc…" className="mt-1.5 w-full resize-y rounded-xl border border-slate-300 px-3 py-2.5 font-normal text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
                </label>

                {requestError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{requestError}</p>}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button type="button" disabled={submittingRequest} onClick={() => { setServiceToRequest(null); onNavigateToMessages(); }} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Hỏi trước qua tin nhắn</button>
                  <button type="submit" disabled={submittingRequest || !requestingElderlyId} className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">{submittingRequest ? "Đang gửi…" : "Gửi yêu cầu"}</button>
                </div>
              </form>
            ) : (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p>Tài khoản chưa có hồ sơ người thân để gắn dịch vụ.</p>
                <button type="button" onClick={() => { setServiceToRequest(null); onNavigateToProfile(); }} className="mt-3 font-semibold underline">Tạo hồ sơ người thân</button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default FamilyAdditionalServicesView;
