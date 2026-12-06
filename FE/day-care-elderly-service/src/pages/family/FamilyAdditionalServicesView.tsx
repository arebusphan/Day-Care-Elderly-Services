import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Bus, HeartHandshake, MessageCircle, Utensils } from "lucide-react";
import FamilyShuttlePanel from "./FamilyShuttlePanel";
import addServiceService, { type AddService } from "../../services/addServiceService";
import elderlyService from "../../services/elderlyService";
import { apiErrorMessage } from "../../lib/apiError";
import type { ElderlyProfileDto } from "../../types/elderly";

interface Props {
  onNavigateToMessages: () => void;
}

const FamilyAdditionalServicesView: React.FC<Props> = ({ onNavigateToMessages }) => {
  const [services, setServices] = useState<AddService[]>([]);
  const [elderly, setElderly] = useState<ElderlyProfileDto[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [servicesError, setServicesError] = useState("");
  const [elderlyError, setElderlyError] = useState("");
  const shuttleSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    addServiceService.list()
      .then((response) => {
        if (response.success && response.data) setServices(response.data);
        else setServicesError(response.message || "Không tải được danh sách dịch vụ.");
      })
      .catch((error: unknown) => setServicesError(apiErrorMessage(error, "Không tải được danh sách dịch vụ.")))
      .finally(() => setLoadingServices(false));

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
    onNavigateToMessages();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 to-white p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wide text-teal-700">Hỗ trợ thêm cho gia đình</p>
        <h2 className="mt-1 text-2xl font-bold text-slate-900">Dịch vụ bổ sung</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Xem nội dung từng dịch vụ và gửi yêu cầu cho trung tâm. Trung tâm sẽ trao đổi kế hoạch phục vụ và chi phí trước khi áp dụng.
        </p>
      </header>

      {loadingServices && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Đang tải danh sách dịch vụ…</div>
      )}
      {servicesError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{servicesError}</div>
      )}

      {!loadingServices && !servicesError && (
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
                  <p className="mt-1"><span className="font-semibold text-slate-700">Chi phí:</span> {service.priceNote}</p>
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
                    <MessageCircle size={16} /> Trao đổi với trung tâm
                  </button>
                )}
              </article>
            );
          })}
        </section>
      )}

      <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
        Nội dung chăm sóc được thống nhất theo hồ sơ và hướng dẫn gia đình cung cấp; dịch vụ không thay thế chẩn đoán hoặc điều trị của bác sĩ.
      </aside>

      {elderlyError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{elderlyError}</div>}
      {!elderlyError && (
        <section ref={shuttleSectionRef} className="scroll-mt-6">
          <FamilyShuttlePanel elderly={elderly.map((person) => ({ elderlyId: person.elderlyId, fullName: person.fullName, address: person.address }))} />
        </section>
      )}
    </div>
  );
};

export default FamilyAdditionalServicesView;
